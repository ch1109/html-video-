"""Read-only usage of registered media IDs, preserving per-export identity."""
from tools import export_manifest, workbench_api as api


def lookup(root, asset_id, scope=None):
    if not isinstance(asset_id,str) or not asset_id.strip() or len(asset_id)>256:
        raise api.WorkbenchError('EDIT_INVALID','请提供有效的素材 ID')
    uses, unverified, registrations = [], [], []
    projects = root.resolve()/'projects'
    catalog = api._read_json_safe(api.safe_resolve(root,'media/catalog.json')) or {}
    shared = {r[k] for r in catalog.get('assets',[]) if isinstance(r,dict)
              and (r.get('assetId') or r.get('id'))==asset_id
              for k in ('file','path','previewKeyframe') if str(r.get(k,'')).startswith('media/')}
    for p in ([projects/scope] if scope else sorted(projects.iterdir())):
        if p.is_symlink() or not p.is_dir() or p.name.startswith('.'):
            continue
        try:
            cfg = api._read_json_safe(api.safe_resolve(p,'project.json'))
            if not isinstance(cfg,dict):
                continue
            reg = api.safe_resolve(p,'assets/assets.json')
            rows = (api._read_json_safe(reg) or {}).get('assets',[])
            refs = {f"projects/{p.name}/{r['path']}" for r in rows if isinstance(r,dict)
                    and (r.get('id') or r.get('assetId'))==asset_id and r.get('path')}
            if refs:
                registrations.append(p.name)
            if refs or shared:
                path = api.safe_resolve(p,'edit/timeline.json')
                if path.exists():
                    current = api._read_json_safe(path)
                    if isinstance(current,dict) and isinstance(current.get('clips'),list):
                        uses.extend(matches(p,current,refs | shared,None))
                    else:
                        unverified.append(dict(projectId=p.name,version=None))
        except (OSError, KeyError, TypeError, ValueError, AttributeError, api.WorkbenchError):
            unverified.append(dict(projectId=p.name,version=None))
            continue
        for rec in cfg.get('exports') or []:
            if not isinstance(rec,dict):
                continue
            version = rec.get('version')
            if not rec.get('manifestSha256'):
                if refs:
                    unverified.append(dict(projectId=p.name,version=version))
                continue
            candidate = False
            try:
                # Only hash videos for manifests that could match this ID.
                manifest = api.safe_resolve(p,f'exports/{api.validate_ident(version)}.manifest.json')
                data = api._read_json_safe(manifest)
                inventory = data['editCheck']['metrics']['licenseInventory']
                candidate = any(item.get('assetId')==asset_id for item in inventory)
                if not refs and not candidate:
                    continue
                evidence = export_manifest.load(p,rec)
                historical = {r['ref'] for r in evidence['editCheck']['metrics']['licenseInventory']
                              if r.get('assetId')==asset_id}
                uses.extend(matches(p,evidence['timeline'],historical,version))
            except (OSError, KeyError, TypeError, ValueError, AttributeError, api.WorkbenchError):
                if refs or candidate:
                    unverified.append(dict(projectId=p.name,version=version))
    return dict(assetId=asset_id,projects=registrations,uses=uses,unverified=unverified)


def matches(p,timeline,refs,version):
    return [dict(projectId=p.name,version=version,revision=timeline.get('revision'),
                 id=c['id'],track=c['track'],frame=c['start'],end=c['start']+c['duration'])
            for c in timeline['clips'] if c.get('src') in refs or c.get('fontSrc') in refs]
