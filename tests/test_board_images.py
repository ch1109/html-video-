import os

from tools.board_images import collect


def test_production_artwork(tmp_path):
    project = tmp_path / 'projects' / 'A'
    folder = project / 'previews' / 'storyboard'
    folder.mkdir(parents=True)
    (project / 'previews' / 'contact-sheet.png').write_bytes(b'sheet')
    assert collect(tmp_path, project)[0]['sheet']
    for name in ('S10.webp', 'S2.jpg', 'S1 开头.png', 'notes.txt', '.partial.png'):
        (folder / name).write_bytes(b'image')
    (folder / 'S3.png').touch()
    (folder / 'bad.png').symlink_to(folder / 'S2.jpg')
    rows = collect(tmp_path, project)
    assert [r['name'] for r in rows] == ['S1 开头', 'S2', 'S10', 'contact-sheet']
    assert '%20' in rows[0]['url']
    (project / 'script.txt').write_text('改过的脚本')
    os.utime(project / 'script.txt', ns=(2 * 10 ** 18, 2 * 10 ** 18))
    assert all(r['stale'] for r in collect(tmp_path, project))
    os.utime(project / 'script.txt', ns=(1, 1))
    assert not any('stale' in r for r in collect(tmp_path, project))
    (folder / 'S2.jpg').write_bytes(b'replacement')
    assert collect(tmp_path, project)[1]['url'] != rows[1]['url']
