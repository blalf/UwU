"""Depuis la v3.4.0 avec les champs de Cap et Marche retirés : ils reviennent, les anciennes valeurs aussi, et ne se retirent plus. Usage : python3 tests/champs.py"""
import functools, http.server, pathlib, shutil, subprocess, tempfile, threading
from playwright.sync_api import sync_playwright, expect
expect.set_options(timeout=8000)
root = pathlib.Path(__file__).parent.parent
www = pathlib.Path(tempfile.mkdtemp()); app = www / 'UwU'; app.mkdir()
subprocess.run(f'git -C {root} archive adfcecc | tar x -C {app}', shell=True, check=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(www)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(), executable_path='/usr/bin/google-chrome', viewport={'width': 360, 'height': 740}, locale='fr-FR')
    pg = ctx.pages[0]; pg.set_default_timeout(8000); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    B = lambda n: pg.get_by_role('button', name=n, exact=True)
    F = lambda n: pg.get_by_label(n, exact=True)
    no_sheet = lambda: expect(pg.locator('dialog')).to_have_count(0)
    def go(*names):
        pg.get_by_role('link', name='Exos', exact=True).click()
        for n in names: pg.locator('.rack a, .exo a').filter(has=pg.get_by_text(n, exact=True)).first.click(); expect(pg.locator('h1')).to_contain_text(n)
    def modifier(): B('Gérer cet exo').click(); pg.locator('.choice', has_text='Modifier').click()
    def vider():
        modifier()
        while B('Retirer cette mesure').count():
            n = B('Retirer cette mesure').count(); B('Retirer cette mesure').first.click(); pg.wait_for_timeout(250)
            if B('Retirer').count(): B('Retirer').click()
            expect(B('Retirer cette mesure')).to_have_count(n - 1)
        B('Enregistrer').click(); no_sheet()
    pg.goto(f'http://localhost:{srv.server_port}/UwU/')
    go('Sortie', 'Cap'); B('Nouveau jour').click(); F('Temps, min').fill('50'); F('Distance').fill('10'); B('Enregistrer').click(); no_sheet()
    pg.wait_for_function("import('./js/store.js').then((s) => s.backups()).then((b) => b.length)")
    pg.evaluate("import('./js/store.js').then((s) => s.backup('auto'))")
    vider(); go('Sortie', 'Marche'); vider(); B('Nouveau jour').click(); expect(pg.locator('.num')).to_have_count(0); B('Fermer').click(); no_sheet()
    go('Musculation', 'Jambes', 'Squat'); vider()
    pg.wait_for_function('navigator.serviceWorker.controller')
    shutil.rmtree(app); shutil.copytree(root, app, ignore=shutil.ignore_patterns('.git', 'tests', 'tools'))
    pg.reload(); B('Mettre à jour').click(); expect(pg.locator('footer')).to_have_text('v3.5.0', timeout=15000)
    for _ in range(2):
        go('Sortie', 'Cap'); expect(pg.locator('.entry')).to_contain_text('10 km'); expect(pg.locator('.entry')).to_contain_text('5:00 min/km')
        for n in ('Cap', 'Marche'):
            go('Sortie', n); B('Nouveau jour').click(); expect(pg.locator('.num')).to_have_count(3); F('Temps, min').fill('30'); F('Distance').fill('3'); expect(F('Vitesse, min')).to_have_attribute('placeholder', '10'); B('Fermer').click(); no_sheet()
            modifier(); expect(pg.locator('.measure')).to_have_count(3); expect(B('Retirer cette mesure')).to_have_count(0); B('Fermer').click(); no_sheet()
        go('Musculation', 'Jambes', 'Squat'); B('Nouveau jour').click(); expect(pg.locator('.num')).to_have_count(2); B('Fermer').click(); no_sheet()
        pg.reload()
    assert not errs, errs
    ctx.close()
print('champs OK')
