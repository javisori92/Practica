"""Prepare a private local QA server directory from complete app assets. No changes to production.
Usage: python prepare-player-qa.py DIST QA_DIR [ASSET_DIR]. Optional ASSET_DIR is a
complete authorized local application checkout for modules absent in sparse DIST.
Only the generated index is instrumented; all assets are symlinked read-only.
Then run verify-player-ui.py CHROMIUM QA_DIR /path/to/official-MS-Basic.sf3.
"""
import sys
from pathlib import Path
base=Path(sys.argv[1]).resolve();out=Path(sys.argv[2]).resolve();out.mkdir(parents=True,exist_ok=True)
fallback=Path(sys.argv[3]).resolve() if len(sys.argv)>3 else base
for root in (base,fallback):
 for file in root.iterdir():
  if file.name=='index.html':continue
  destination=out/file.name
  if not destination.exists():destination.symlink_to(file.resolve(),target_is_directory=file.is_dir())
source=(base/'index.html').read_text()
hook="window.playerQA={seed:async xml=>{const p=await PulsoImport.read(new File([xml],'qa.musicxml'));p.arcadePrincipal=PracticaVoiceTrack.sourceConfig(p,PracticaVoiceTrack.choices(p)[0].index);await PulsoEngrave.remember(p.id,{format:'musicxml',bytes:new TextEncoder().encode(xml)});pieces.push(p);return p.id;},state:()=>({flow:flowMode,view,inst:instrumentId,all:!!piece.playerAll,notes:notes.length,colors:piece.playerAll?.colors.length,groups:groups.length,playing:!!hearing,preparing:playerPreparing,native:!!hearing?.nativeOriginal,events:hearing?.events?.length,beat:timeBeat,part,source:piece.tracks[part].name,rows:piece.playerAll?.rows.length,status:$('status')?.textContent,meter:PracticaOutput.meter(),bank:audio?PulsoTimbres.activeBank(audio,'piano'):null}),setView:next=>setView(next),forceNative:yes=>safeSet('playerNativeMSBasic',yes),nativeError:()=>{PulsoEngrave.renderNativeMSBasic=async()=>{throw Error('MS Basic test-only forced native failure')}},engraving:()=>PulsoEngrave.readiness(piece,part),sourceParts:async()=>{const src=await PulsoEngrave.adaptationSource(piece,part);return new DOMParser().parseFromString(new TextDecoder().decode(src.bytes),'application/xml').querySelectorAll('score-partwise > part').length;},clip:()=>({count:notes.length,groups:[...new Set(notes.map(n=>n.playerGroup))].length,lanes:Math.max(...notes.map(n=>n.playerLanes||0))})};\n"
at=source.index("if(catalogError){const warning=$('catalogStorageWarning')")
(out/'index.html').write_text(source[:at]+hook+source[at:])
