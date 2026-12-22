"""Mise à jour depuis la v3.1.0 : la sous-catégorie Abdos devient Autre en gardant ce qui est noté. Usage : python3 tests/abdos.py"""
import functools, http.server, pathlib, shutil, subprocess, tempfile, threading
from playwright.sync_api import sync_playwright, expect
root = pathlib.Path(__file__).parent.parent
www = pathlib.Path(tempfile.mkdtemp()); app = www / 'UwU'; app.mkdir()
subprocess.run(f'git -C {root} archive dcaa228 | tar x -C {app}', shell=True, check=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(www)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(), executable_path='/usr/bin/google-chrome', viewport={'width': 360, 'height': 740}, locale='fr-FR')
    pg = ctx.pages[0]; pg.set_default_timeout(8000)
    B = lambda n: pg.get_by_role('button', name=n, exact=True)
    go = lambda t: pg.locator('.rack a', has_text=t).click()
    pg.goto(f'http://localhost:{srv.server_port}/UwU/'); go('Calisthénie'); go('Abdos'); pg.locator('.exo a').first.click()
    B('Nouveau jour').click(); pg.get_by_label('Reps', exact=True).fill('25'); B('Enregistrer').click(); expect(pg.locator('.entry')).to_have_count(1)
    pg.wait_for_function('navigator.serviceWorker.controller')
    shutil.rmtree(app); shutil.copytree(root, app, ignore=shutil.ignore_patterns('.git', 'tests', 'tools'))
    pg.reload(); B('Mettre à jour').click(); expect(pg.locator('.crumbs')).to_have_text('Calisthénie / Autre', timeout=15000); expect(pg.locator('.entry')).to_contain_text('25')
    for t in ('Calisthénie', 'Musculation'):
        pg.get_by_role('link', name='Exos', exact=True).click(); go(t); expect(pg.locator('.rack li')).to_have_count(5); expect(pg.locator('.rack a', has_text='Autre')).to_have_count(1)
    ctx.close()
print('abdos OK')
