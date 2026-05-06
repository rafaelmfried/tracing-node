# Terminal colors
RESET=\033[0m
CYAN=\033[36m
GREEN=\033[32m
YELLOW=\033[33m
RED=\033[31m

.DEFAULT_GOAL := help

.PHONY: help install dev typecheck test test-unit test-e2e build swagger clean

help: ## Mostra esta tela de ajuda com todos os targets documentados
	@./scripts/make-help.sh $(firstword $(MAKEFILE_LIST))

##@ Desenvolvimento

install: ## pnpm install
	@printf "$(CYAN)Installing deps...$(RESET)\n"
	@pnpm install

dev: ## Roda o servidor em modo watch (tsx)
	@pnpm dev

typecheck: ## Verifica tipos sem emitir
	@pnpm typecheck

##@ Testes

test: ## Roda toda a suíte (vitest, requer Docker para testcontainers)
	@printf "$(CYAN)Running full test suite...$(RESET)\n"
	@pnpm test

test-unit: ## Roda só os testes em tests/unit/
	@pnpm test:unit

test-e2e: ## Roda só os testes em tests/e2e/
	@pnpm test:e2e

##@ Documentação

swagger: ## Gera docs/swagger.{json,yaml} a partir do schema do Fastify (sem subir DB)
	@printf "$(CYAN)Generating OpenAPI specs from Fastify schema...$(RESET)\n"
	@pnpm openapi
	@printf "$(GREEN)Specs gerados em docs/.$(RESET)\n"

##@ Build

build: ## tsc build em ./dist
	@printf "$(CYAN)Building TypeScript...$(RESET)\n"
	@pnpm build
	@printf "$(GREEN)Build at ./dist.$(RESET)\n"

##@ Limpeza

clean: ## Remove node_modules, dist e coverage
	@printf "$(YELLOW)Cleaning...$(RESET)\n"
	@rm -rf node_modules dist coverage
	@printf "$(GREEN)Done.$(RESET)\n"

# Para subir o ambiente completo (Postgres + Tempo + Grafana + esta API),
# use o monorepo pai:  https://github.com/rafaelmfried/tracing
#   cd ..
#   make up node     # ou: make up all
