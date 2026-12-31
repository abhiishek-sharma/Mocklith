"""Expose the last Qwen hidden vector and compute the existing LM head for that token only."""
from pathlib import Path
import json
import onnx
from onnx import TensorProto,helper
from fetch_v7 import verify

root=Path("weights/v7-q4")
source=root/"model_q4.onnx"
verify(source,json.loads(Path("models-v7.json").read_text())["q4"]["files"]["onnx/model_q4.onnx"])
model=onnx.load(source)
g=model.graph
head=g.node[-1]
assert head.op_type=="MatMulNBits" and head.output[0]=="logits"
size={a.name:a.i for a in head.attribute}
print(size,flush=True)
g.initializer.append(helper.make_tensor("final_index",TensorProto.INT64,[],[-1]))
node=helper.make_node("Gather",[head.input[0],"final_index"],["last_hidden"],axis=1)
head.input[0]="last_hidden"
g.node.insert(len(g.node)-1,node)
del g.output[:]
for name,n in [("logits",size["N"]),("last_hidden",size["K"])]:
    g.output.append(helper.make_tensor_value_info(name,TensorProto.FLOAT,[1,n]))
onnx.save(model,root/"last.onnx")
verify(root/"last.onnx",json.loads(Path("models-v7.json").read_text())["q4"]["last_sha256"])
