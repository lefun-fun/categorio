.PHONY: all
all: fix check test

.PHONY: install
install:
	pnpm install

.PHONY: dev
dev:
	pnpm vite --host

.PHONY: build
build:
	rm -rf dist
	pnpm lingui compile
	pnpm vite build
	cp -r src/locales dist/
	pnpm tsc --emitDeclarationOnly

.PHONY: fix
fix:
	pnpm lingui extract --clean
	pnpm eslint --fix .
	pnpm prettier --write .

.PHONY: check
check:
	pnpm eslint .
	pnpm prettier --check .
	pnpm tsc --noEmit

.PHONY: test
test:
	pnpm vitest run --dir src
