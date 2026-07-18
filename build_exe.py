import os
import sys
import subprocess
import shutil

ROOT = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.join(ROOT, 'frontend')
BACKEND_DIR = os.path.join(ROOT, 'backend')
DIST_TARGET = os.path.join(BACKEND_DIR, 'frontend_dist')

def build_frontend():
    print('=== Building Frontend (npm run build) ===')
    subprocess.run(['npm.cmd', 'run', 'build'], cwd=FRONTEND_DIR, check=True)

    if os.path.exists(DIST_TARGET):
        shutil.rmtree(DIST_TARGET)

    src = os.path.join(FRONTEND_DIR, 'dist')
    shutil.copytree(src, DIST_TARGET)
    print(f'Copied build to {DIST_TARGET}')


def build_exe():
    print('\n=== Building .exe with PyInstaller ===')

    try:
        import PyInstaller
    except ImportError:
        subprocess.run([sys.executable, '-m', 'pip', 'install', 'pyinstaller'], check=True)

    icon_path = os.path.join(ROOT, 'backend', 'icon.ico')
    icon_args = ['--icon', icon_path] if os.path.exists(icon_path) else []

    dist_path = os.path.join(ROOT, 'dist')

    cmd = [
        sys.executable, '-m', 'PyInstaller',
        '--onefile',
        '--noconsole',
        '--name', 'AppQLNhaTro',
        '--distpath', dist_path,
        '--workpath', os.path.join(ROOT, 'build_temp'),
        '--specpath', os.path.join(ROOT, 'build_temp'),
    ] + icon_args

    cmd.append('--add-data')
    cmd.append(f'{DIST_TARGET}{os.pathsep}frontend_dist')

    schema = os.path.join(BACKEND_DIR, 'mysql_schema.sql')
    if os.path.exists(schema):
        cmd.extend(['--add-data', f'{schema}{os.pathsep}.'])

    excel = os.path.join(ROOT, 'DinhDangNguoiO.xlsx')
    if os.path.exists(excel):
        cmd.extend(['--add-data', f'{excel}{os.pathsep}.'])

    cmd.append(os.path.join(BACKEND_DIR, 'main.py'))

    subprocess.run(cmd, check=True)

    exe_path = os.path.join(dist_path, 'AppQLNhaTro.exe')
    if os.path.exists(exe_path):
        size_mb = os.path.getsize(exe_path) / (1024 * 1024)
        print(f'\nDone! {exe_path} ({size_mb:.1f} MB)')
    else:
        print(f'\nDone! Check {dist_path} folder')


if __name__ == '__main__':
    build_frontend()
    build_exe()
