# OnMusic — Streaming & Catálogo Musical Híbrido

Plataforma web de streaming e descoberta musical movida a **APIs reais (Deezer + Audius)**, sem arquivos de áudio/vídeo pesados no repositório.

> Evolução completa do projeto original da faculdade (5º período de Ciência da Computação — IF Sul de Minas, Campus Passos/MG), agora com arquitetura moderna, 60 FPS, player contínuo, fila de reprodução e playlists persistidas.

## Funcionalidades

- **Motor Híbrido de APIs (`assets/js/api.js`)**
  - **Deezer API:** Busca em milhões de músicas, Top Charts ao vivo, páginas de gênero, modal de perfil do **Artista** (fãs, top músicas e álbuns) e modal de tracklist do **Álbum** (previews de 30s).
  - **Audius API:** Streaming gratuito de **faixas completas em 320kbps** (sem limite de 30 segundos).
  - **Modo Inteligente:** Usa o proxy em cache do `server.js` (`/api/deezer/*` e `/api/audius/*`) localmente e faz fallback automático via JSONP/CORS caso hospedado de forma estática (ex.: GitHub Pages).
- **Player Global Contínuo (`assets/js/player.js`)**
  - Play/Pause, Anterior/Próxima, Aleatório, Repetir, barra de progresso, controle de volume/mudo e **Fila de Reprodução (Queue Drawer)**.
  - Atalhos de teclado: `Espaço` (play/pause), `←` / `→` (avançar/retroceder 5s), `M` (mudo).
- **Playlists, Favoritas e Histórico**
  - Criação de playlists personalizadas, músicas favoritas e histórico recente salvos no `localStorage`.

## Estrutura do Projeto

```text
MusicasOnlineBS-main/
├── index.html                  # Página inicial com catálogo ao vivo, artistas, álbuns e playlists
├── server.js                   # Servidor Node.js (arquivos estáticos + proxy em cache das APIs)
├── package.json                # Metadados e script de inicialização (npm start)
├── README.md                   # Documentação do projeto
├── .gitignore                  # Arquivos ignorados pelo Git
├── pages/
│   └── genres/                 # Páginas dedicadas a cada gênero musical
│       ├── funk.html
│       ├── pagode.html
│       ├── pop.html
│       ├── rap.html
│       ├── rock.html
│       └── sertanejo.html
└── assets/
    ├── css/
    │   ├── vendor/
    │   │   └── bootstrap.min.css
    │   ├── global.css          # Tema dark-gold, cards, player fixo, modais e fila
    │   ├── home.css            # Hero 60fps, toolbar de filtros e cards de playlists
    │   └── genre.css           # Hero das páginas de gênero
    ├── js/
    │   ├── api.js              # Cliente híbrido Deezer + Audius com cache em memória
    │   ├── player.js           # Motor de áudio, fila, favoritos e playlists (localStorage)
    │   └── app.js              # Orquestração da UI, filtros, busca e modais
    ├── fonts/                  # Fontes customizadas (.ttf / .otf)
    └── img/
        ├── brand/              # Logo e favicon
        ├── genres/             # Imagens de capa das páginas de gênero
        └── social/             # Ícones de redes sociais do rodapé
```

## Como Executar Localmente

1. Certifique-se de ter o **Node.js** instalado (zero dependências externas necessárias).
2. No diretório do projeto, execute:
   ```bash
   npm start
   ```
3. Acesse **http://localhost:8080** no navegador.

## Créditos Originais

- **Autor:** Luis Otávio
- **Orientação:** Profª Janaina Faustino Leite (IF Sul de Minas — Campus Passos/MG)
