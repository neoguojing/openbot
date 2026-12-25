.DEFAULT_GOAL := help

.PHONY: help install dev build check preview clean

help:
	@echo "Available targets:"
	@echo "  make install  Install dependencies from package-lock.json"
	@echo "  make dev      Start the Vite development server"
	@echo "  make build    Type-check and create the production bundle"
	@echo "  make check    Run the production build as a validation check"
	@echo "  make preview  Serve the production bundle locally"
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

clean:
	node -e "require('node:fs').rmSync('dist', { recursive: true, force: true })"
