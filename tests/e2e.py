"""Parcours complet dans Chrome mobile. Usage : python3 tests/e2e.py [dossier_captures]"""
import functools, http.server, json, pathlib, shutil, sys, tempfile, threading
from playwright.sync_api import sync_playwright, expect
expect.set_options(timeout=6000)
root = pathlib.Path(__file__).parent.parent
shots = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp())
shots.mkdir(exist_ok=True)
www = pathlib.Path(tempfile.mkdtemp())
app = www / 'UwU'
shutil.copytree(root, app, ignore=shutil.ignore_patterns('.git', 'tests', 'tools'))


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(www)))
threading.Thread(target=srv.serve_forever, daemon=True).start()

with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(
        tempfile.mkdtemp(), executable_path='/usr/bin/google-chrome', viewport={'width': 360, 'height': 740},
        device_scale_factor=2, has_touch=True, is_mobile=True, locale='fr-FR', timezone_id='Europe/Paris', accept_downloads=True)
    ctx.set_default_timeout(6000)
    pg = ctx.pages[0]
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))

    def shot(n):
        pg.wait_for_timeout(300)
        pg.screenshot(path=str(shots / f'{n}.png'))

    B = lambda n: pg.get_by_role('button', name=n, exact=True)
    F = lambda n: pg.get_by_label(n, exact=True)
    tab = lambda n: pg.get_by_role('link', name=n, exact=True).click()
    title = lambda t: expect(pg.locator('h1')).to_contain_text(t)
    no_sheet = lambda: expect(pg.locator('dialog')).to_have_count(0)
    choice = lambda t: pg.locator('.choice', has=pg.get_by_text(t, exact=True)).click()

    def emoji(q):
        B('Choisir un emoji').click()
        pg.get_by_label('Chercher un emoji').fill(q)
        pg.locator('.emojis button').first.click()
        expect(pg.locator('dialog')).to_have_count(1)

    def mesure(i, nom, unite=''):
        if i: B('+ Mesure').click()
        F('Nom de la mesure').nth(i).fill(nom)
        F('Unité').nth(i).fill(unite)

    pg.goto(f'http://localhost:{srv.server_port}/UwU/')
    expect(pg.locator('.rack li')).to_have_count(2); shot('00-modeles')
    # les modèles supprimés ne reviennent pas tout seuls
    for n in ('Course à pied', 'Musculation'):
        pg.locator('.rack a', has_text=n).click(); title(n); pg.get_by_role('button', name='Gérer cet').click(); choice('Supprimer')
        if n == 'Musculation': B('Supprimer').click()
        expect(pg.locator('.toast')).to_contain_text(n)
    pg.reload(); expect(pg.get_by_text("C'est vide")).to_be_visible(); shot('01-vide')
    pg.evaluate("caches.open('ivoire-v1')")  # une autre app du même domaine ne doit rien perdre

    # catégorie > sous-catégorie > exo avec mesure calculée
    B('Créer une catégorie').click(); F('Nom').fill('Musculation')
    B('Choisir un emoji').click(); expect(pg.locator('.emojis button').first).to_be_visible(); shot('02-emoji'); pg.go_back()
    expect(pg.locator('dialog')).to_have_count(1); expect(F('Nom')).to_have_value('Musculation')
    emoji('biceps'); shot('03-categorie'); B('Créer').click(); title('Musculation')
    B('Créer une sous-catégorie').click(); F('Nom').fill('Bras'); B('Créer').click(); title('Bras')
    B('Créer un exo').click(); F('Nom').fill('Curl haltères')
    mesure(0, 'Poids', 'kg'); mesure(1, 'Répétitions', 'reps')
    B('+ Calcul').click(); F('Nom de la mesure').nth(2).fill('Volume'); F('Unité').nth(2).fill('kg')
    F('Première mesure').select_option(label='Poids'); F('Deuxième mesure').select_option(label='Répétitions')
    pg.get_by_label('Plusieurs séries').check(); shot('04-exo'); B('Créer').click(); title('Curl haltères')

    S = lambda i: pg.locator('.set').nth(i)
    def seance(sets, date):
        B('Noter mes stats').click()
        while pg.locator('.set').count() < len(sets): B('+ Série').click()
        for i, (k, r) in enumerate(sets):
            S(i).get_by_label('Poids', exact=True).fill(k); S(i).get_by_label('Répétitions', exact=True).fill(r)
        F('Date et heure').fill(date); B('Enregistrer').click(); no_sheet()
    seance([('10', '12'), ('12', '10')], '2026-11-20T18:00')
    seance([('12', '12'), ('12,5', '8')], '2026-12-03T18:00')
    seance([('12', '12'), ('14', '8'), ('14', '7')], '2026-12-14T18:00')
    expect(pg.locator('.toast')).to_contain_text('Nouveau record : Poids 14 kg')

    # brouillon gardé si l'app est tuée en pleine séance, bouton retour, saisie invalide
    B('Noter mes stats').click(); expect(pg.locator('.set')).to_have_count(3)
    S(0).get_by_role('button', name='Plus, Poids').click(); expect(S(0).get_by_label('Poids', exact=True)).to_have_value('13')
    S(0).get_by_label('Répétitions', exact=True).fill('10'); shot('05-seance'); pg.wait_for_timeout(400); pg.reload()
    B('Reprendre la saisie en cours').click(); expect(S(0).get_by_label('Répétitions', exact=True)).to_have_value('10')
    pg.go_back(); no_sheet(); title('Curl haltères')
    B('Reprendre la saisie en cours').click(); B('Reprendre').click(); expect(S(2).get_by_label('Poids', exact=True)).to_have_value('14')
    S(0).get_by_label('Poids', exact=True).fill('abc'); B('Enregistrer').click()
    expect(pg.locator('.toast')).to_contain_text('nombre'); expect(pg.locator('dialog')).to_have_count(1)
    S(0).get_by_label('Poids', exact=True).fill('15'); B('Enregistrer').click()
    expect(pg.get_by_text('Historique (4)')).to_be_visible(); pg.wait_for_timeout(3600)
    pg.screenshot(path=str(shots / '06-stats.png'), full_page=True)
    pg.locator('.entry').first.click(); B('Supprimer').click(); expect(pg.get_by_text('Historique (3)')).to_be_visible()
    B('Annuler').click(); expect(pg.get_by_text('Historique (4)')).to_be_visible()
    B('Retour').click(); title('Bras'); B('Retour').click(); title('Musculation'); shot('07-categorie'); B('Retour').click()

    # course : durée et allure ; exo hors catégorie et sans mesure
    B('Ajouter un exo ou une catégorie').click(); shot('08-ajouter'); choice('Catégorie'); F('Nom').fill('Course à pied'); emoji('courir'); B('Créer').click()
    B('Créer un exo').click(); F('Nom').fill('Sortie longue'); mesure(0, 'Distance', 'km'); mesure(1, 'Temps')
    pg.locator('.measure').nth(1).get_by_role('button', name='Durée').click()
    B('+ Calcul').click(); F('Nom de la mesure').nth(2).fill('Allure'); F('Unité').nth(2).fill('/km')
    F('Première mesure').select_option(label='Temps'); B('÷').click(); F('Deuxième mesure').select_option(label='Distance')
    pg.locator('.measure').nth(2).get_by_role('button', name='le plus bas').click(); B('Créer').click()
    B('Noter mes stats').click(); F('Distance').fill('10'); F('Temps, min').fill('52'); F('Temps, s').fill('30'); shot('09-course'); B('Enregistrer').click()
    expect(pg.locator('.records')).to_contain_text('5:15 /km')
    tab('Exos'); B('Ajouter un exo ou une catégorie').click(); choice('Exo'); F('Nom').fill('Étirements'); B('Créer').click()
    B('Noter mes stats').click(); B('Enregistrer').click(); expect(pg.locator('.entry').first).to_contain_text('Fait')
    tab('Exos'); expect(pg.locator('.rack li')).to_have_count(3); pg.wait_for_timeout(3600); shot('10-accueil')

    # ordre par glisser
    B("Changer l'ordre").click(); g = pg.locator('.grip').nth(0).bounding_box(); t = pg.locator('.reorder li').nth(1).bounding_box()
    pg.mouse.move(g['x'] + 20, g['y'] + 20); pg.mouse.down(); pg.mouse.move(g['x'] + 20, t['y'] + 45, steps=6); pg.mouse.up()
    B('Enregistrer').click(); expect(pg.locator('.rack li').first).to_contain_text('Course')
    tab('Journal'); shot('11-journal')

    # export, suppression annulée
    tab('Réglages'); shot('12-reglages')
    with pg.expect_download() as dl: pg.locator('.entry', has_text='Un fichier à garder').click()
    f = shots / 'save.blalf'; dl.value.save_as(f)
    assert dl.value.suggested_filename.endswith('.blalf') and len(json.loads(f.read_text())['entries']) == 6
    tab('Exos'); pg.locator('.rack a', has_text='Musculation').click(); B('Gérer cette catégorie').click(); choice('Supprimer')
    expect(pg.locator('dialog')).to_contain_text('1 exo et 4 enregistrements'); B('Supprimer').click()
    expect(pg.locator('.rack li')).to_have_count(2); B('Annuler').click(); expect(pg.locator('.rack li')).to_have_count(3)

    # hors ligne, puis mise à jour : les données restent
    pg.wait_for_function('navigator.serviceWorker.controller'); ctx.set_offline(True); pg.reload()
    expect(pg.locator('.rack li')).to_have_count(3); ctx.set_offline(False)
    (app / 'js/version.js').write_text("self.APP_VERSION = '9.9.9';")
    tab('Réglages'); pg.locator('.entry', has_text='mise à jour').click(); B('Mettre à jour').click()
    expect(pg.locator('footer')).to_have_text('v9.9.9', timeout=15000)
    tab('Exos'); expect(pg.locator('.rack li')).to_have_count(3)
    ks = sorted(pg.evaluate('caches.keys()')); assert ks == ['ivoire-v1', 'uwu-sport-9.9.9'], ks

    # import
    tab('Réglages')
    with pg.expect_file_chooser() as fc: pg.locator('.entry', has_text='Depuis un fichier').click()
    fc.value.set_files(str(f)); choice('Tout remplacer'); expect(pg.locator('.toast')).to_contain_text('importée')
    B('Sombre').click(); pg.wait_for_timeout(3500); tab('Exos'); shot('13-sombre')
    pg.locator('.rack a', has_text='Musculation').click(); title('Musculation'); pg.locator('.rack a').first.click(); title('Bras'); pg.locator('.exo a').first.click(); title('Curl'); shot('14-sombre-exo')
    for w in (320, 360):
        pg.set_viewport_size({'width': w, 'height': 640})
        assert pg.evaluate('document.documentElement.scrollWidth') <= w, w
    pg.set_viewport_size({'width': 320, 'height': 640}); B('Noter mes stats').click(); shot('15-petit')
    assert not errs, errs
    ctx.close()
print('e2e OK', shots)
