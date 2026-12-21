from films import *
import importlib,traceback

def main(keys):
    failures=[]
    for key in keys:
        try:
            importlib.import_module('do_'+key)
        except Exception:
            err=traceback.format_exc();(Q/(key+'-interruption.log')).write_text(err);print(err[-760:],flush=True);failures.append(key)
    if failures:raise SystemExit(str(failures))
