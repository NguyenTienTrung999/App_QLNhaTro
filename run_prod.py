"""
Production runner: serves built frontend from frontend/dist/ via local HTTP server.
Requires: npm run build (or run build_exe.py) first.
"""
import os
import sys

# Ensure frontend is built
frontend_dist = os.path.join(os.path.dirname(__file__), 'frontend', 'dist')
if not os.path.exists(frontend_dist):
    print('Frontend not built! Run `cd frontend && npm run build` first.')
    sys.exit(1)

# Ensure copy exists in backend
backend_dist = os.path.join(os.path.dirname(__file__), 'backend', 'frontend_dist')
if not os.path.exists(backend_dist):
    import shutil
    shutil.copytree(frontend_dist, backend_dist)
    print(f'Copied frontend build to {backend_dist}')

# Run backend in production mode
backend_dir = os.path.join(os.path.dirname(__file__), 'backend')
sys.argv = ['main.py', '--prod']
os.chdir(backend_dir)
exec(open(os.path.join(backend_dir, 'main.py')).read())
