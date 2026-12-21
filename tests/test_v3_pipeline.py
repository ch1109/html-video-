import json, shutil
from pathlib import Path
import pytest
from tools import shot_cache, prepare_local, media_ingest, quick_take


def test_query_sentence_filters_license(tmp_path):
    catalog=tmp_path/'catalog.json'
    catalog.write_text(json.dumps({'assets':[{'id':'A','tags':['晨光'],'license':'commercial-ok'}, {'id':'B','tags':['晨光'],'license':'restricted'}]}))
    assert [x['id'] for x in media_ingest.search_local_catalog(catalog,keywords=['找一束晨光下的纸船'],tags=[],commercial_only=True)]==['A']
    assert not media_ingest.search_local_catalog(catalog,keywords=['找一束晨光下的纸船'],tags=[],semantic=False)


def test_non_independent_pages_use_existing_renderer(tmp_path):
    cfg={'delivery':{'fps':30}};html=tmp_path/'output_video.html';board=tmp_path/'plan/storyboard.json';board.parent.mkdir();board.write_text(json.dumps({'fps':30,'scenes':[{'shots':[{'startFrame':0,'endFrameExclusive':30}]}]}))
    data=shot_cache.timeline([dict(frames=30)])
    for body in ('<html></html>',data+'fetch(',data+'Math.random(',data.replace('30','31'),data+data):
        html.write_text(body);assert shot_cache.plan(tmp_path,cfg) is None
    html.write_text(data);assert shot_cache.plan(tmp_path,cfg)
    cfg['delivery']['alpha']=True;assert shot_cache.plan(tmp_path,cfg) is None


def test_reject_invalid_take_before_export(tmp_path):
    (tmp_path/'project.json').write_text(json.dumps({'engine':'html-director','delivery':{'frames':45,'fps':30}}))
    with pytest.raises(ValueError):quick_take.run(tmp_path,44,2)
    assert not (tmp_path/'previews').exists()
