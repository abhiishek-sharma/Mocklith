"""CPU inference for private, opt-in candidate/job comparisons."""
from pathlib import Path
import json
import os
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer
from fetch_v7 import verify

ROOT = Path(__file__).resolve().parent
PREFIX = '<|im_start|>system\nJudge whether the Document meets the requirements based on the Query and the Instruct provided. Note that the answer can only be "yes" or "no".<|im_end|>\n<|im_start|>user\n'
SUFFIX = '<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n'


class Cross:
    def __init__(self, name, *, last=False):
        if name not in ("bge","q4"):
            raise ValueError("Unknown cross-encoder")
        self.name = name
        folder=ROOT/"weights"/("v7-"+name)
        spec=json.loads((ROOT/"models-v7.json").read_text())[name]
        for path,sha in spec["files"].items():
            if last and path.endswith(".onnx"):
                verify(folder/"last.onnx",spec["last_sha256"])
            else:
                verify(folder/Path(path).name,sha)
        self.tok=Tokenizer.from_file(str(folder/"tokenizer.json"))
        self.tok.no_padding()
        self.tok.no_truncation()
        opts=ort.SessionOptions()
        opts.intra_op_num_threads=max(1, min(16, int(os.environ.get("FIT_THREADS","3"))))
        opts.add_session_config_entry("session.intra_op.allow_spinning","0")
        opts.inter_op_num_threads=1
        opts.enable_cpu_mem_arena=False
        self.session=ort.InferenceSession(str(folder/("model_int8.onnx" if name=="bge" else ("last.onnx" if last else "model_q4.onnx"))),
                                          opts, providers=["CPUExecutionProvider"])
        if name=="bge":
            self.tok.enable_truncation(144,strategy="only_second")
            self.tok.enable_padding(pad_id=self.tok.token_to_id("<pad>"),pad_token="<pad>")
        else:
            self.end=self.tok.encode(SUFFIX,add_special_tokens=False).ids
            self.yes,self.no=(self.tok.token_to_id(s) for s in ("yes","no"))

    def run(self, pairs):
        if self.name=="bge":
            result=[]
            for start in range(0,len(pairs),8):
                rows=self.tok.encode_batch(pairs[start:start+8])
                vals=dict(input_ids=[r.ids for r in rows],attention_mask=[r.attention_mask for r in rows],
                          token_type_ids=[r.type_ids for r in rows])
                data={i.name:np.array(vals[i.name],dtype=np.int64) for i in self.session.get_inputs()}
                result.extend(self.session.run(None,data)[0][:,0])
            return np.array(result)
        return np.array([self.qwen(query,doc) for query,doc in pairs])

    def qwen(self, query, doc, features=False):
        prompt=PREFIX+"<Instruct>: Does the candidate have the skills for this role?\n<Query>: "+query.replace("<|","")+"\n<Document>: "+doc.replace("<|","")
        ids=self.tok.encode(prompt,add_special_tokens=False).ids[:208-len(self.end)]+self.end
        data={"input_ids":np.array([ids],np.int64),"attention_mask":np.ones((1,len(ids)),np.int64),
              "position_ids":np.arange(len(ids),dtype=np.int64)[None,:]}
        for item in self.session.get_inputs():
            if item.name.startswith("past_key_values."):
                data[item.name]=np.zeros((1,8,0,128),np.float32)
        outputs=self.session.run(["logits","last_hidden"] if features else ["logits"],{i.name:data[i.name] for i in self.session.get_inputs()})
        result=outputs[0]
        logits=result.reshape(-1,result.shape[-1])[-1]
        score=float(logits[self.yes]-logits[self.no])
        return (score,outputs[1][0]) if features else score
