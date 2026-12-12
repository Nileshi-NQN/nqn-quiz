# NQN-Quiz (Web)

Web-Version der NQN-Quiz-App (statisch auf GitHub Pages, als App installierbar).
Die Fragenpakete liegen **nicht** im Repo, sondern in Supabase und sind nur für
freigeschaltete Nutzer lesbar (Row Level Security). Fortschritt wird im Browser gespeichert.

- `config.js`: Supabase-URL + öffentlicher anon-Key
- `webapi.js`: Login, Freischaltung, Pakete laden (ersetzt das Python-Backend der exe)
- Neue Nutzer registrieren sich selbst und werden in Supabase in der Tabelle `nutzer`
  mit dem Häkchen `freigeschaltet` freigegeben.
