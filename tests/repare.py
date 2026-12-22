"""Depuis la v3.3.0, avec Squat, Course et une sous-catégorie supprimés par erreur : tout revient, une seule fois. Usage : python3 tests/repare.py [captures]"""
import functools, http.server, pathlib, re, shutil, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright, expect
expect.set_options(timeout=8000)
root = pathlib.Path(__file__).parent.parent
shots = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()); shots.mkdir(exist_ok=True)
www = pathlib.Path(tempfile.mkdtemp()); app = www / 'UwU'; app.mkdir()
subprocess.run(f'git -C {root} archive f9a936a | tar x -C {app}', shell=True, check=True)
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
    title = lambda t: expect(pg.locator('h1')).to_contain_text(t)
    def go(*names):
        pg.get_by_role('link', name='Exos', exact=True).click()
        for n in names: pg.locator('.rack a, .exo a').filter(has=pg.get_by_text(n, exact=True)).first.click(); title(n)
    def suppr():
        pg.get_by_role('button', name='Gérer cet').click(); pg.locator('.choice', has_text='Supprimer').click()
        pg.wait_for_timeout(300)
        if B('Supprimer').count(): B('Supprimer').click()
        expect(pg.locator('.toast')).to_contain_text('supprimé'); expect(pg.locator('dialog')).to_have_count(0)
    def noter(champ, v):
        B('Nouveau jour').click(); F(champ).fill(v); B('Enregistrer').click(); expect(pg.locator('dialog')).to_have_count(0)
    pg.goto(f'http://localhost:{srv.server_port}/UwU/')
    go('Musculation', 'Jambes', 'Fentes'); noter('Reps', '11')
    go('Musculation', 'Jambes', 'Squat'); suppr(); go('Musculation', 'Jambes', 'Leg curl'); suppr(); go('Course à pied'); suppr(); go('Calisthénie', 'Jambes'); suppr()
    pg.wait_for_function('navigator.serviceWorker.controller')
    shutil.rmtree(app); shutil.copytree(root, app, ignore=shutil.ignore_patterns('.git', 'tests', 'tools'))
    pg.reload(); B('Mettre à jour').click(); expect(pg.locator('footer')).to_have_text('v3.4.0', timeout=15000)
    for _ in range(2):
        go(); expect(pg.locator('.rack li')).to_have_text([re.compile(t) for t in ('Sortie', 'Musculation', 'Calisthénie')])
        go('Sortie'); expect(pg.locator('.exo')).to_have_count(2)
        go('Musculation', 'Jambes'); expect(pg.locator('.exo')).to_have_count(6); expect(pg.locator('.exo').first).to_contain_text('Squat')
        go('Calisthénie'); expect(pg.locator('.rack li')).to_have_count(5); go('Calisthénie', 'Jambes'); expect(pg.locator('.exo')).to_have_count(6)
        pg.reload()
    go('Musculation', 'Jambes', 'Fentes'); expect(pg.locator('.entry')).to_have_count(1)
    go('Sortie'); pg.screenshot(path=str(shots / '40-sortie.png'))
    # effacer un jour : l'exo reste, et on peut annuler
    go('Sortie', 'Marche'); noter('Distance', '4'); noter('Distance', '5'); pg.wait_for_timeout(3600); pg.screenshot(path=str(shots / '41-marche.png'))
    pg.locator('.del').first.click(); expect(pg.locator('.entry')).to_have_count(1); B('Annuler').click(); expect(pg.locator('.entry')).to_have_count(2)
    for n in (1, 0): pg.locator('.del').first.click(); expect(pg.locator('.entry')).to_have_count(n)
    title('Marche'); pg.get_by_role('button', name='Gérer cet').click(); expect(pg.locator('dialog .danger-t')).to_have_count(0); expect(pg.locator('dialog')).to_contain_text('corbeille'); pg.go_back()
    # renommer ne crée pas de doublon
    go('Musculation', 'Jambes'); B('Gérer cette catégorie').click(); pg.locator('.choice', has_text='Modifier').click(); F('Nom').fill('Cuisses'); B('Enregistrer').click(); expect(pg.locator('dialog')).to_have_count(0); pg.reload(); title('Cuisses'); go('Musculation'); expect(pg.locator('.rack li')).to_have_count(5)
    assert not errs, errs
    ctx.close()
print('repare OK')
