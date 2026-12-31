"""Serialize Quill’s script-free graph using the public Rive runtime file format.

This writer handles this graph's objects only. It emits no assets, code, or
signatures. Keep the RML as the source for editing the graph in Rive.
"""
from pathlib import Path
from struct import pack
from xml.etree.ElementTree import parse

source = Path(__file__).resolve().parent
scene = parse(source / "scene.rml").getroot()
artboard = scene.find("Artboard")
model = scene.find("ViewModel")
machine = artboard.find("StateMachine")
layer = machine.find("StateMachineLayer")
animations = artboard.findall("LinearAnimation")
states = list(layer)
properties = [child for child in model if child.tag.startswith("ViewModelProperty")]
indices = {node.attrib["id"]: index for index, node in enumerate(states) if "id" in node.attrib}
animation_indices = {node.attrib["id"]: index for index, node in enumerate(animations)}
property_indices = {node.attrib["id"]: index for index, node in enumerate(properties)}


def unsigned(number):
    number = int(number)
    output = bytearray()
    while number >= 128:
        output.append((number & 127) | 128)
        number >>= 7
    output.append(number)
    return output


def payload(data):
    return unsigned(len(data)) + data


def name(value):
    return payload(value.encode())


def record(type_key, *fields):
    output = unsigned(type_key)
    for key, value in fields:
        output += unsigned(key) + value
    return output + b"\x00"


def view_path(path):
    model_id, property_id = path.split("-")
    assert model_id == model.attrib["id"]
    return payload(unsigned(0) + unsigned(property_indices[property_id]))


# Header, format version 7.0, file ID and an empty property table.
output = b"RIVE\x07\x00\x00\x00"
output += record(23)  # Backboard
output += record(435, (557, name(model.attrib["name"])))
for prop in properties:
    output += record(431 if prop.tag == "ViewModelPropertyNumber" else 502, (557, name(prop.attrib["name"])))
instance = model.find("ViewModelInstance")
output += record(437, (4, name(instance.attrib["name"])), (566, unsigned(0)))
for value in instance:
    index = (554, unsigned(property_indices[value.attrib["viewModelPropertyId"]]))
    if value.tag == "ViewModelInstanceTrigger":
        output += record(501, index)
    else:
        output += record(442, index, (575, pack("<f", float(value.attrib["propertyValue"]))))
output += record(1, (4, name(artboard.attrib["name"])), (7, pack("<f", 1)),
                 (8, pack("<f", 1)), (236, unsigned(0)), (583, unsigned(0)))
for animation in animations:
    output += record(31, (55, name(animation.attrib["name"])))

output += record(53, (55, name(machine.attrib["name"])))
output += record(57, (138, name(layer.attrib["name"])))
state_types = {"AnyState": 62, "EntryState": 63, "ExitState": 64, "AnimationState": 61}
for state in states:
    fields = []
    if state.tag == "AnimationState":
        fields.append((149, unsigned(animation_indices[state.attrib["animationId"]])))
    output += record(state_types[state.tag], *fields)
    for child in state:
        if child.tag == "StateMachineFireTrigger":
            output += record(614, (871, view_path(child.attrib["viewModelPathIds"])))
            continue
        assert child.tag == "StateTransition"
        output += record(65, (151, unsigned(indices[child.attrib["stateToId"]])))
        for condition in child:
            bind = condition.find(".//DataBindContext")
            threshold = condition.find("TransitionValueNumberComparator")
            assert condition.tag == "TransitionViewModelCondition" and condition.attrib.get("opValue") == "equal"
            output += record(482)
            output += record(473)
            output += record(447, (586, unsigned(bind.attrib["propertyKey"])), (588, view_path(bind.attrib["sourcePathIds"])))
            output += record(479)
            output += record(484, (652, pack("<f", float(threshold.attrib["value"]))))

(source / "../../public/mascots/quill.riv").resolve().write_bytes(output)
