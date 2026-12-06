"""Blender-run destructive acceptance tests for the building asset validator."""
def run_destructive_tests(result, validator_module):
    import bpy
    validate=validator_module.validate_asset
    report=[]
    def expect_fail(label, mutated, budgets=None):
        outcome=validate(mutated, budgets=budgets)
        if outcome.passed: raise AssertionError(label+" unexpectedly passed")
        report.append({"test":label,"passed":True,"errors":outcome.errors[:2]})
    # 1: missing LOD1
    damaged=dict(result); damaged["lod1"]=None
    expect_fail("delete_lod1",damaged)
    # 2: remove all entrance triggers, retaining the visual entrance mesh.
    entrance=result["entrance"]
    trigger_objs=[o for o in entrance.objects if o.get("semantic_role")=="entrance_trigger"]
    for o in trigger_objs: o["semantic_role"]="not_a_trigger"
    expect_fail("delete_all_entrances",result)
    for o in trigger_objs: o["semantic_role"]="entrance_trigger"
    # 3: invalid photo_verified type
    root=result["root"]; original=root["photo_verified"]; root["photo_verified"]="false"
    expect_fail("photo_verified_string",result); root["photo_verified"]=original
    # 4: append 21st unique material to a live mesh, then remove it.
    obj=next(o for o in result["lod0"].objects if o.type=="MESH")
    added=[]
    for i in range(21):
        mat=bpy.data.materials.new("INVALID_EXTRA_MATERIAL_%02d"%i)
        obj.data.materials.append(mat); added.append(mat)
    expect_fail("21st_material",result)
    for _ in added: obj.data.materials.pop(index=len(obj.data.materials)-1)
    for mat in added: bpy.data.materials.remove(mat)
    # 5: triangle budget deliberately reduced to 100
    expect_fail("triangle_budget_100",result,{"lod0_triangles":100})
    return report
