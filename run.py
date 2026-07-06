import subprocess
import time
import os
import sys
import socket

def is_port_open(host, port):
    try:
        # socket.create_connection resolves both IPv4 and IPv6 automatically
        with socket.create_connection((host, port), timeout=0.5):
            return True
    except OSError:
        return False

def main():
    root_dir = os.path.dirname(os.path.abspath(__file__))
    frontend_dir = os.path.join(root_dir, 'frontend')
    backend_dir = os.path.join(root_dir, 'backend')
    
    # 1. Start the Frontend (Vite Dev Server)
    print("Starting Frontend (Vite dev server)...")
    frontend_process = subprocess.Popen(
        ['npm', 'run', 'dev'],
        cwd=frontend_dir,
        shell=True
    )
    
    # 2. Wait for Frontend port 5173 to be ready (timeout 10 seconds)
    print("Waiting for Vite dev server to start on port 5173...")
    for _ in range(20):
        if is_port_open('localhost', 5173):
            print("Vite dev server is ready!")
            break
        time.sleep(0.5)
    else:
        print("Warning: Port 5173 not detected, attempting to start backend anyway...")

    # 3. Start the Backend using venv's python
    print("Starting Backend (pywebview)...")
    venv_python = os.path.join(backend_dir, 'venv', 'Scripts', 'python.exe')
    if not os.path.exists(venv_python):
        # Fallback to standard python if venv python doesn't exist
        venv_python = 'python'
        
    main_py = os.path.join(backend_dir, 'main.py')
    
    try:
        # Run backend synchronously (blocks until window is closed)
        subprocess.run([venv_python, main_py], cwd=backend_dir, check=True)
    except KeyboardInterrupt:
        print("\nStopping services...")
    finally:
        # 4. Cleanup frontend process when backend exits
        print("Stopping Frontend dev server...")
        frontend_process.terminate()
        try:
            frontend_process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            frontend_process.kill()
        print("Done!")

if __name__ == '__main__':
    main()
