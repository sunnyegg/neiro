GO ?= go
WAILS3 ?= wails3
WAILS3_VERSION ?= v3.1.0
PNPM ?= pnpm
GOLANGCI_LINT_VERSION ?= v2.13.1

.PHONY: help version release release-linux release-windows install deps system-deps build dev run package test test-fe lint lint-fe typecheck fmt doctor clean

help:
	@printf '%s\n' \
		'install     Install system deps, the Wails CLI and project dependencies' \
		'deps        Install Go modules and frontend pnpm packages' \
		'system-deps Install Linux system libraries (GTK4, WebKitGTK 6, GStreamer)' \
		'build       Build the production binary (bin/neiro)' \
		'dev         Run the app in development mode (Vite + live Go rebuilds)' \
		'run         Run the built binary' \
		'package     Build a platform installer/bundle' \
		'version     Set the app version: make version V=X.Y.Z' \
		'release     Build the Linux and Windows releases into bin/release' \
		'test        Run all Go tests' \
		'test-fe     Run frontend tests' \
		'fmt         Format Go source files' \
		'lint        Run golangci-lint' \
		'lint-fe     Run oxlint on the frontend' \
		'typecheck   Run TypeScript type checking on the frontend' \
		'doctor      Check Wails system dependencies' \
		'clean       Remove generated build output'

install: system-deps
	$(GO) install github.com/wailsapp/wails/v3/cmd/wails3@$(WAILS3_VERSION)
	$(MAKE) deps

deps:
	$(GO) mod download
	$(PNPM) --dir frontend install

system-deps:
ifeq ($(shell uname -s),Linux)
	sudo apt-get update
	sudo apt-get install -y libgtk-4-dev libwebkitgtk-6.0-dev \
		gstreamer1.0-plugins-base gstreamer1.0-plugins-good \
		gstreamer1.0-plugins-bad gstreamer1.0-libav
endif

build:
	$(WAILS3) build

dev:
	$(WAILS3) dev

run:
	./bin/neiro

package:
	$(WAILS3) package

version:
	scripts/set-version.sh $(V)

release-linux:
	scripts/build-linux.sh

release-windows:
	scripts/build-windows.sh

release: release-linux release-windows
	cd bin/release && sha256sum neiro-* > SHA256SUMS

test:
	$(GO) test ./...

test-fe:
	$(PNPM) --dir frontend test

fmt:
	$(GO) fmt ./...

lint:
	$(GO) run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@$(GOLANGCI_LINT_VERSION) run

lint-fe:
	$(PNPM) --dir frontend lint

typecheck:
	$(PNPM) --dir frontend typecheck

doctor:
	$(WAILS3) doctor

clean:
	rm -rf bin frontend/dist
