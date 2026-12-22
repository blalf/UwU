"""Mise à jour depuis la v1.0.0 avec des données dedans, puis modèles et séances. Usage : python3 tests/seances.py [captures]"""
import functools, http.server, pathlib, shutil, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright, expect
expect.set_options(timeout=6000)
root = pathlib.Path(__file__).parent.parent
shots = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()); shots.mkdir(exist_ok=True)
www = pathlib.Path(tempfile.mkdtemp()); app = www / 'UwU'; app.mkdir()
subprocess.run(f'git -C {root} archive 997fd6e | tar x -C {app}', shell=True, check=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(www)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(), executable_path='/usr/bin/google-chrome', viewport={'width': 360, 'height': 740}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='fr-FR', timezone_id='Europe/Paris')
    ctx.set_default_timeout(6000); pg = ctx.pages[0]; errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    def shot(n): pg.wait_for_timeout(300); pg.screenshot(path=str(shots / f'{n}.png'))
    B = lambda n: pg.get_by_role('button', name=n, exact=True)
    F = lambda n: pg.get_by_label(n, exact=True)
    tab = lambda n: pg.get_by_role('link', name=n, exact=True).click()
    title = lambda t: expect(pg.locator('h1')).to_contain_text(t)
    no_sheet = lambda: expect(pg.locator('dialog')).to_have_count(0)
    # v1 avec une donnée
    pg.goto(f'http://localhost:{srv.server_port}/UwU/'); B('Créer un exo').click(); F('Nom').fill('Pompes'); F('Nom de la mesure').fill('Reps'); B('Créer').click()
    B('Enregistrer une séance').click(); F('Reps').fill('30'); B('Enregistrer').click(); expect(pg.locator('.entry')).to_have_count(1)
    pg.wait_for_function('navigator.serviceWorker.controller'); pg.reload()
    shutil.rmtree(app); shutil.copytree(root, app, ignore=shutil.ignore_patterns('.git', 'tests', 'tools'))
    tab('Réglages'); pg.locator('.entry', has_text='mise à jour').click(); B('Mettre à jour').click(); expect(pg.locator('footer')).to_have_text('v3.5.0', timeout=15000)
    tab('Exos'); expect(pg.locator('.rack li')).to_have_count(4); pg.locator('.rack a', has_text='Pompes').click(); expect(pg.locator('.entry')).to_have_count(1); expect(pg.locator('.entry').first).to_contain_text('30')
    tab('Exos'); shot('20-accueil')
    # course : champs facultatifs, vitesse calculée ou tapée
    pg.locator('.rack a', has_text='Sortie').click(); pg.locator('.exo a', has_text='Cap').click()
    B('Nouveau jour').click(); F('Distance').fill('10'); F('Temps, min').fill('50'); expect(F('Vitesse, min')).to_have_attribute('placeholder', '5'); expect(F('Vitesse, h')).to_have_count(0); shot('21-course'); B('Enregistrer').click(); no_sheet()
    expect(pg.locator('.entry').first).to_contain_text('50:0010 km5:00 min/km')
    B('Nouveau jour').click(); F('Vitesse, min').fill('6'); F('Vitesse, s').fill('15'); B('Enregistrer').click(); expect(pg.locator('.entry')).to_have_count(2); expect(pg.locator('.entry').first).to_contain_text('6:15 min/km')
    # calisthénie : reps avec lest facultatif, exos tenus en durée
    tab('Exos'); pg.locator('.rack a', has_text='Calisthénie').click(); expect(pg.locator('.rack li')).to_have_count(5); shot('33-cali')
    pg.locator('.rack a', has_text='Autre').click(); title('Autre'); shot('34-abdos'); pg.get_by_role('link', name='Gainage Rien').click(); title('Gainage')
    B('Nouveau jour').click(); F('Durée, min').fill('1'); F('Durée, s').fill('15'); B('Enregistrer').click(); expect(pg.locator('.entry')).to_contain_text('1:15')
    tab('Exos'); pg.locator('.rack a', has_text='Calisthénie').click(); pg.locator('.rack a', has_text='Dos et pecs').click(); pg.locator('.exo a').first.click(); title('Pompes')
    B('Nouveau jour').click(); F('Reps').fill('20'); B('Enregistrer').click(); expect(pg.locator('.sets-t .line')).to_have_text('120 reps')
    # muscu : exo créé dans Épaules part avec Reps et Poids
    tab('Exos'); pg.locator('.rack a', has_text='Musculation').click(); title('Musculation'); shot('22-muscu'); pg.locator('.rack a', has_text='Épaules').click(); title('Épaules'); shot('23-epaules')
    B('Ajouter un exo ou une catégorie').click(); pg.locator('.choice').first.click(); expect(F('Nom de la mesure').nth(0)).to_have_value('Reps'); expect(F('Nom de la mesure').nth(1)).to_have_value('Poids'); F('Nom').fill('Shrugs'); B('Créer').click(); title('Shrugs')
    set_ = lambda i, r, k: (pg.locator('.set').nth(i).get_by_label('Reps', exact=True).fill(r), pg.locator('.set').nth(i).get_by_label('Poids', exact=True).fill(k))
    # le jour noté se rouvre pour y ajouter des séries, même si l'app est tuée entre-temps
    B('Nouveau jour').click(); set_(0, '10', '20'); B('Enregistrer').click(); no_sheet()
    pg.locator('.entry').first.click(); expect(pg.locator('.set')).to_have_count(1); B('+ Série').click(); set_(1, '8', '22,5'); pg.wait_for_timeout(400); pg.reload()
    pg.locator('.entry').first.click(); expect(pg.locator('.set').nth(1).get_by_label('Poids', exact=True)).to_have_value('22,5'); B('Annuler ces changements').click(); expect(pg.locator('.set')).to_have_count(1)
    B('+ Série').click(); set_(1, '8', '22,5'); B('+ Série').click(); set_(2, '6', '25'); B('Enregistrer').click(); no_sheet()
    expect(pg.locator('.entry')).to_have_count(1); expect(pg.locator('.entry').first.locator('.sets-t .line')).to_have_count(3); pg.wait_for_timeout(3500); shot('31-series')
    # le bouton crée toujours un nouveau jour, vide. Fermer sans enregistrer ne laisse rien derrière, sauf si on annule
    vide = lambda: (expect(pg.locator('.set')).to_have_count(1), [(expect(pg.locator('.set input').nth(k)).to_have_value(''), expect(pg.locator('.set input').nth(k)).to_have_attribute('placeholder', '')) for k in (0, 1)])
    B('Nouveau jour').click(); vide(); shot('35-vide'); set_(0, '9', '99'); pg.wait_for_timeout(400); pg.go_back(); no_sheet(); expect(pg.locator('.toast')).to_contain_text("Rien n'a été enregistré"); B('Nouveau jour').click(); vide(); B('Fermer').click(); no_sheet()
    B('Retour').click(); title('Épaules'); B('Noter mes stats, Shrugs').click(); vide(); set_(0, '9', '99'); B('Fermer').click(); no_sheet(); B('Reprendre').click(); expect(pg.locator('.set').first.get_by_label('Poids', exact=True)).to_have_value('99'); B('Fermer').click(); no_sheet()
    pg.locator('.exo a', has_text='Shrugs').click(); title('Shrugs')
    B('Nouveau jour').click(); set_(0, '5', '30'); B('Enregistrer').click(); no_sheet()
    expect(pg.locator('.entry')).to_have_count(2); pg.locator('.entry').first.click(); expect(pg.locator('.set')).to_have_count(1); B('Supprimer').click(); expect(pg.locator('.entry')).to_have_count(1)
    tab('Journal'); expect(pg.locator('.entry', has_text='Shrugs')).to_have_count(1); expect(pg.locator('.entry', has_text='Shrugs').locator('.sets-t .line')).to_have_count(3)
    # séance
    tab('Séances'); shot('24-seances-vide'); B('Nouvelle séance').click(); F('Nom').fill('Push')
    for e in ('Développé militaire', 'Développé couché', 'Élévations latérales'): pg.locator('.pick', has_text=e).first.locator('input').check()
    shot('25-nouvelle'); B('Commencer avec 3 exos').click(); title('Push')
    B('Développé militaire, noter').click(); set_(0, '10', '40'); B('+ Série').click(); set_(1, '10', '40'); B('+ Série').click(); set_(2, '8', '42,5'); shot('26-saisie'); B('Enregistrer').click(); no_sheet()
    expect(pg.locator('tr').first.locator('td:not(.fill)')).to_have_count(3)
    B('Développé couché, noter').click(); set_(0, '8', '60'); B('Enregistrer').click(); no_sheet()
    # on rouvre pour ajouter une série ; une stat notée ailleurs rejoint la séance en cours
    B('Développé couché, modifier').click(); B('+ Série').click(); set_(1, '6', '65'); B('Enregistrer').click(); no_sheet()
    tab('Exos'); expect(pg.locator('.live')).to_contain_text('Push'); pg.locator('.rack a', has_text='Sortie').click(); pg.locator('.exo a', has_text='Cap').click(); B('Nouveau jour').click(); F('Distance').fill('2'); B('Enregistrer').click(); no_sheet()
    tab('Séances'); pg.locator('.live').click(); expect(pg.locator('tr')).to_have_count(4); expect(pg.locator('tr').nth(1).locator('td:not(.fill)')).to_have_count(2); pg.wait_for_timeout(3500); shot('27-seance')
    B('Terminer la séance').click(); B('Refaire cette séance').click(); expect(F('Nom')).to_have_value('Push'); B('Commencer avec 4 exos').click(); expect(pg.locator('.ghost').first).to_contain_text('10 reps'); expect(pg.locator('tr.done')).to_have_count(0); pg.wait_for_timeout(3500); shot('28-refaire')
    B('Développé militaire, noter').click(); vide(); set_(0, '12', '40'); B('Enregistrer').click(); expect(pg.locator('tr.done')).to_have_count(1)
    B('Gérer cette séance').click(); pg.locator('.choice', has_text='Supprimer la séance').first.click(); expect(pg.locator('.list li')).to_have_count(1); B('Annuler').click(); expect(pg.locator('.live')).to_be_visible()
    tab('Exos'); pg.locator('.rack a', has_text='Musculation').click(); pg.locator('.rack a', has_text='Épaules').click(); pg.locator('.exo a', has_text='militaire').click(); expect(pg.locator('.entry')).to_have_count(2); shot('29-exo')
    pg.reload(); expect(pg.locator('.entry')).to_have_count(2)
    pg.set_viewport_size({'width': 320, 'height': 640}); tab('Séances'); pg.locator('.live').click(); title('Push'); assert pg.evaluate('document.documentElement.scrollWidth') <= 320; shot('30-petit')
    assert not errs, errs
    ctx.close()
print('seances OK')
