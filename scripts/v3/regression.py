from session import *
assert (Q/'pass-6.json').exists()
if '--candidate' in sys.argv:
    Q = Q / 'candidate'
    Q.mkdir(exist_ok=True)
args=[sys.executable,'-m','pytest','--disable-warnings','--tb=short','--maxfail=25','--junitxml='+str(Q/'regression.xml')]
with (Q/'suite.log').open('w') as out:
    test=subprocess.run(args,stdout=out,stderr=subprocess.STDOUT)
print((Q/'suite.log').read_text()[-1300:]);sys.exit(test.returncode)