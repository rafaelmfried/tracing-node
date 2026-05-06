COMPOSE_FILE_PATH=./docker/compose.yaml

# Terminal colors
RESET=\033[0m
CYAN=\033[36m
GREEN=\033[32m
YELLOW=\033[33m
RED=\033[31m

.DEFAULT_GOAL := help

.PHONY: help install dev typecheck test test-unit test-e2e build up down restart logs clean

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

##@ Build

build: ## tsc build em ./dist
	@printf "$(CYAN)Building TypeScript...$(RESET)\n"
	@pnpm build
	@printf "$(GREEN)Build at ./dist.$(RESET)\n"

##@ Ambiente Docker

up: ## Sobe api-dev + postgres do tracing-node (porta 8091)
	@printf "$(YELLOW)Starting tracing-node containers...$(RESET)\n"
	@docker compose -f $(COMPOSE_FILE_PATH) --env-file .env up -d --build
	@printf "$(GREEN)Containers up.$(RESET)\n"

down: ## Para os containers
	@printf "$(RED)Stopping containers...$(RESET)\n"
	@docker compose -f $(COMPOSE_FILE_PATH) --env-file .env down
	@printf "$(GREEN)Containers stopped.$(RESET)\n"

restart: ## down + up
	@$(MAKE) down
	@$(MAKE) up

logs: ## Tail dos logs do api-dev
	@docker compose -f $(COMPOSE_FILE_PATH) logs -f api-dev

##@ Limpeza

clean: ## Remove node_modules, dist e coverage
	@printf "$(YELLOW)Cleaning...$(RESET)\n"
	@rm -rf node_modules dist coverage
	@printf "$(GREEN)Done.$(RESET)\n"
