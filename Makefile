.DEFAULT_GOAL := help

.PHONY: help install dev build check preview desktop-dev desktop desktop-windows desktop-linux clean

help:
	@echo "Available targets:"
	@echo "  make install  Install dependencies from package-lock.json"
	@echo "  make dev      Start the Vite development server"
	@echo "  make build    Type-check and create the production bundle"
	@echo "  make check    Run the production build as a validation check"
	@echo "  make preview  Serve the production bundle locally"
	@echo "  make desktop-dev  Run the Electron app with Vite hot reload"
	@echo "  make desktop      Package for the current operating system"
	@echo "  make desktop-windows  Build a Windows NSIS installer"
	@echo "  make desktop-linux    Build Linux AppImage and deb packages"
	@echo "  make clean    Remove generated dist/ output"

install:
	npm ci

dev:
	npm run dev

build:
	npm run build

check: build

preview:
	npm run preview

desktop-dev:
	npm run desktop:dev

desktop:
	npm run desktop:dist

desktop-windows:
	npm run desktop:dist:windows

desktop-linux:
	npm run desktop:dist:linux

clean:
	node -e "require('node:fs').rmSync('dist', { recursive: true, force: true }); require('node:fs').rmSync('release', { recursive: true, force: true })"
