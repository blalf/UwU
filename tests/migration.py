"""Séries éclatées en plusieurs entrées par la v2.0.0 : la mise à jour doit les regrouper. Usage : python3 tests/migration.py"""
import functools, http.server, pathlib, shutil, subprocess, tempfile, threading
from playwright.sync_api import sync_playwright, expect
expect.set_options(timeout=8000)
root = pathlib.Path(__file__).parent.parent
www = pathlib.Path(tempfile.mkdtemp()); app = www / 'UwU'; app.mkdir()
subprocess.run(f'git -C {root} archive 598f38a | tar x -C {app}', shell=True, check=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(www)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(), executable_path='/usr/bin/google-chrome', viewport={'width': 360, 'height': 740}, locale='fr-FR')
    pg = ctx.pages[0]; pg.set_default_timeout(8000); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    B = lambda n: pg.get_by_role('button', name=n, exact=True)
    pg.goto(f'http://localhost:{srv.server_port}/UwU/')
    pg.locator('.rack a', has_text='Course').click()
    B('Noter mes stats').click(); pg.get_by_label('Vitesse', exact=True).fill('10'); B('Enregistrer').click(); expect(pg.locator('dialog')).to_have_count(0); pg.get_by_role('link', name='Exos').click()
    for t in ('Musculation', 'Bras'): pg.locator('.rack a', has_text=t).click(); expect(pg.locator('h1')).to_contain_text(t)
    pg.locator('.exo a').first.click()
    for r in ('10', '8', '6'):
        B('Noter mes stats').click(); pg.locator('.set').first.get_by_label('Reps', exact=True).fill(r); B('Enregistrer').click(); expect(pg.locator('dialog')).to_have_count(0)
    expect(pg.get_by_text('Historique (3)')).to_be_visible(); pg.wait_for_function('navigator.serviceWorker.controller')
    shutil.rmtree(app); shutil.copytree(root, app, ignore=shutil.ignore_patterns('.git', 'tests', 'tools'))
    pg.reload(); B('Mettre à jour').click()
    expect(pg.locator('.entry')).to_have_count(1); expect(pg.locator('.entry').first.locator('.sets-t .line')).to_have_text(['110 reps', '28 reps', '36 reps'])
    pg.reload(); expect(pg.locator('.entry')).to_have_count(1)
    pg.get_by_role('link', name='Exos').click(); pg.locator('.rack a', has_text='Course').click(); expect(pg.locator('.entry')).to_contain_text('6:00 min/km')
    # « Autre » arrive dans la Musculation déjà là, une seule fois
    pg.get_by_role('link', name='Exos').click(); pg.locator('.rack a', has_text='Musculation').click(); expect(pg.locator('.rack li')).to_have_count(5); expect(pg.locator('.rack li').last).to_contain_text('Autre')
    pg.reload(); expect(pg.locator('.rack li')).to_have_count(5)
    # la calisthénie arrive avec la mise à jour, et ne revient pas si on la supprime
    pg.get_by_role('link', name='Exos').click(); expect(pg.locator('.rack li')).to_have_count(3); pg.locator('.rack a', has_text='Calisthénie').click(); B('Gérer cette catégorie').click(); pg.locator('.choice', has_text='Supprimer').click(); B('Supprimer').click()
    expect(pg.locator('.rack li')).to_have_count(2); pg.reload(); expect(pg.locator('.rack li')).to_have_count(2)
    assert not errs, errs
    ctx.close()
print('migration OK')
