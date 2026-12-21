"""Génère les PNG depuis icons/icon.svg. Usage : python3 tools/icons.py"""
import pathlib
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).parent.parent / 'icons'
svg = (root / 'icon.svg').read_text()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for name, size, radius in [('icon-192', 192, 22), ('icon-512', 512, 22), ('maskable-512', 512, 0), ('apple-180', 180, 0)]:
        pg = b.new_page(viewport={'width': size, 'height': size})
        pg.set_content(f'<style>body{{margin:0}}svg{{display:block;width:{size}px;height:{size}px;border-radius:{radius}%}}</style>{svg}')
        pg.screenshot(path=str(root / f'{name}.png'), omit_background=True)
    b.close()
