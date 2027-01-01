"""Build the bundled cast and a real importable example through the shared validator."""
from pathlib import Path
import shutil,sys,tempfile
here = Path(__file__).resolve().parent
out = here.parent / "验收/桌面伙伴"
assets = out / ("桌伴工坊.build" if sys.platform=="darwin" else "桌伴工坊.app") / "Contents/Resources"
sys.path.insert(0,str(here.parent / "skills/layered-pet-rig/scripts"))
import pet
shutil.copyfile(pet.ASSETS/"dragon.json",assets/"contract.json")
# Existing releases with a custom skeleton opt in here. New packs use strict validation.
for name,room,custom in [("dragon","atelier",False),("gemini","observatory",False),
                         ("deepseek","bathysphere",False),("claude","harbor",False),
                         ("paper-crane","observatory",False)]:
    card=pet.read(here/"cast"/(name+".json"))
    model=out/("小白龙.langcore/characters/white-dragon" if card["rigProfile"]=="dragon" else "伙伴/"+name)
    with tempfile.TemporaryDirectory() as tmp:
        src=Path(tmp)
        shutil.copytree(model/"parts",src/"parts")
        shutil.copyfile(model/"avatar.png",src/"avatar.png")
        shutil.copyfile(here/"room"/(room+".png"),src/"room.png")
        shutil.copyfile(here/"room/props.png",src/"props.png")
        if (model/"forearm.png").is_file():
            shutil.copyfile(model/"forearm.png",src/"forearm.png")
        pet.materialize(src,src/"pack",card,pet.layers_from(model))
        target=out/"纸鸢.zip" if name=="paper-crane" else assets/(name+".zip")
        pet.export(src/"pack",src/"result.zip",allow_custom_proportions=custom)
        shutil.copyfile(src/"result.zip",target)
