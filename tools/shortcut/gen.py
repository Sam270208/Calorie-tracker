"""Generates the "Sync to Ember" Shortcut as an XML plist.

Deliberately dumb: read recent Health samples, send their raw details to Ember.
All sums, averages and day-bucketing happen on the server.
"""
import plistlib
import uuid

OBJ = "￼"  # placeholder character that a variable attachment replaces
NS = uuid.UUID("6f1d9c1e-4c0b-4d7e-9b6a-0e5b1a2c3d4e")


def uid(name):
    return str(uuid.uuid5(NS, name)).upper()


def text(s):
    """Plain text in a token-string field."""
    return {"Value": {"string": s}, "WFSerializationType": "WFTextTokenString"}


def ref(out_uuid, out_name):
    """A field that is exactly one variable."""
    return {
        "Value": {
            "attachmentsByRange": {"{0, 1}": {"OutputName": out_name, "OutputUUID": out_uuid, "Type": "ActionOutput"}},
            "string": OBJ,
        },
        "WFSerializationType": "WFTextTokenString",
    }


def action(identifier, params):
    return {"WFWorkflowActionIdentifier": f"is.workflow.actions.{identifier}", "WFWorkflowActionParameters": params}


def find(key, health_type, days):
    """Find Health Samples: Type is <health_type>, Start Date is in the last <days> days."""
    name = f"{key} samples"
    act = action(
        "filter.health.quantity",
        {
            "UUID": uid(name),
            "CustomOutputName": name,
            "WFContentItemFilter": {
                "Value": {
                    "WFActionParameterFilterPrefix": 1,
                    "WFContentPredicateBoundedDate": False,
                    "WFActionParameterFilterTemplates": [
                        {
                            "Bounded": True,
                            "Operator": 4,
                            "Property": "Type",
                            "Removable": False,
                            "Values": {"Enumeration": {"Value": health_type, "WFSerializationType": "WFStringSubstitutableState"}},
                        },
                        {
                            "Bounded": True,
                            "Operator": 1001,
                            "Property": "Start Date",
                            "Removable": False,
                            "Values": {"Number": str(days), "Unit": 16},
                        },
                    ],
                },
                "WFSerializationType": "WFContentPredicateTableTemplate",
            },
        },
    )
    return act, (uid(name), name)


def detail(key, prop, source):
    """Get Details of Health Sample."""
    name = f"{key} {prop.lower()}"
    act = action(
        "properties.health.quantity",
        {
            "UUID": uid(name),
            "CustomOutputName": name,
            "WFContentItemPropertyName": prop,
            "WFInput": {
                "Value": {"OutputName": source[1], "OutputUUID": source[0], "Type": "ActionOutput"},
                "WFSerializationType": "WFTextTokenAttachment",
            },
        },
    )
    return act, (uid(name), name)


def json_item(k, value):
    return {"WFItemType": 0, "WFKey": text(k), "WFValue": value}


def post(name, link, items):
    act = action(
        "downloadurl",
        {
            "UUID": uid(name),
            "CustomOutputName": name,
            "WFURL": ref(*link),
            "WFHTTPMethod": "POST",
            "WFHTTPBodyType": "JSON",
            "WFJSONValues": {"Value": {"WFDictionaryFieldValueItems": items}, "WFSerializationType": "WFDictionaryFieldValue"},
        },
    )
    return act, (uid(name), name)


def block(key, health_type, days, props):
    """One health type: find it, pull out the listed details, return the actions and JSON fields."""
    acts, fields = [], []
    f, samples = find(key, health_type, days)
    acts.append(f)
    for prop, suffix in props:
        d, out = detail(key, prop, samples)
        acts.append(d)
        fields.append(json_item(f"{key}_{suffix}", ref(*out)))
    return acts, fields


V, D, E, S, U = ("Value", "v"), ("Start Date", "d"), ("End Date", "e"), ("Source", "s"), ("Unit", "u")
# (key, Find Health Samples label, days back, details).
# Every label here has run on a real iPhone. "Oxygen Saturation" did not work
# as a label for blood oxygen, so that reading is left out.
CORE = [
    ("steps", "Steps", 2, [V, D, S]),
    ("sleep", "Sleep", 2, [V, D, E]),
    ("active", "Active Calories", 2, [V, D, S, U]),
]
EXTRA = [
    ("rhr", "Resting Heart Rate", 2, [V, D]),
    ("weight", "Weight", 14, [V, D, U]),
    ("hrv", "Heart Rate Variability", 2, [V, D]),
]


def build(full):
    link_name = "Ember sync link"
    link = (uid(link_name), link_name)
    actions = [
        action("gettext", {"UUID": link[0], "CustomOutputName": link_name, "WFTextActionText": "PASTE YOUR EMBER SYNC LINK HERE"})
    ]

    fields = [json_item("v", text("2")), json_item("part", text("core"))]
    for key, label, days, props in CORE:
        a, f = block(key, label, days, props)
        actions += a
        fields += f
    p, reply = post("Ember reply", link, fields)
    actions.append(p)
    actions.append(
        action(
            "notification",
            {
                "UUID": uid("notify"),
                "WFNotificationActionTitle": text("Ember"),
                "WFNotificationActionBody": ref(*reply),
                "WFNotificationActionSound": False,
            },
        )
    )
    if full:
        # Each of these is sent on its own, after the core data is safely away.
        for key, label, days, props in EXTRA:
            a, f = block(key, label, days, props)
            actions += a
            p, _ = post(f"Ember reply {key}", link, [json_item("v", text("2")), json_item("part", text(key))] + f)
            actions.append(p)

    return {
        "WFWorkflowActions": actions,
        "WFWorkflowClientVersion": "2700.0.4",
        "WFWorkflowHasOutputFallback": False,
        "WFWorkflowIcon": {"WFWorkflowIconGlyphNumber": 61440, "WFWorkflowIconStartColor": 4251333119},
        "WFWorkflowImportQuestions": [
            {
                "ActionIndex": 0,
                "Category": "Parameter",
                "DefaultValue": "",
                "ParameterKey": "WFTextActionText",
                "Text": "Paste your Ember sync link (copy it from Ember: More, Devices)",
            }
        ],
        "WFWorkflowInputContentItemClasses": [],
        "WFWorkflowMinimumClientVersion": 900,
        "WFWorkflowMinimumClientVersionString": "900",
        "WFWorkflowName": "Sync to Ember",
        "WFWorkflowOutputContentItemClasses": [],
        "WFWorkflowTypes": [],
    }


if __name__ == "__main__":
    for variant, full in (("full", True), ("basic", False)):
        data = build(full)
        with open(f"sync-to-ember-{variant}.xml", "wb") as fh:
            plistlib.dump(data, fh, fmt=plistlib.FMT_XML, sort_keys=True)
        print(variant, len(data["WFWorkflowActions"]), "actions")
