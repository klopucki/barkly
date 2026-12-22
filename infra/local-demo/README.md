# Lokalne dane demonstracyjne

Po uruchomieniu aplikacji przez `docker compose -f infra/docker-compose.yml up -d --build`
można uzupełnić lokalną bazę i magazyn zdjęć:

```bash
python3 infra/local-demo/seed.py
```

Lokalne API domyślnie używa strefy `Europe/Warsaw`, aby godziny zajęć były zgodne
z domyślną strefą przeglądarki używaną podczas odbioru demo. Dla innej lokalnej
strefy ustaw `BARKLY_TZ` przy uruchamianiu Docker Compose i użyj tej samej strefy
w przeglądarce oraz przy uzupełnianiu terminów.

Skrypt korzysta z pakietu Python `requests` i działa wyłącznie na lokalnym adresie
`127.0.0.1:4200`. Tworzy osobne konta demo, szkoły, zajęcia, artykuły, psy, wpisy,
zapisy, reakcje, komentarze i zdjęcia przez API aplikacji. Nie usuwa ani nie zmienia danych innych kont.
Konta demo mają też przykład współopieki i zaproszenia do profilu psa.
Ponowne uruchomienie uzupełnia brakujące dane; gdy demonstracyjne zajęcia miną,
tworzy następne terminy. Dostępne są dwa konta:

Jeśli pakiet nie jest dostępny, zainstaluj go w swoim środowisku Pythona poleceniem
`python3 -m pip install requests`.

| Konto | E-mail | Hasło |
| --- | --- | --- |
| Opiekun | `opiekun@demo.barkly.invalid` | `BarklyDemo2026!` |
| Administrator szkoły | `szkola@demo.barkly.invalid` | `BarklyDemo2026!` |

To jawne dane testowe przeznaczone wyłącznie do lokalnego środowiska. Dane i zdjęcia
pozostają w wolumenach Docker po zwykłym restarcie kontenerów; usunięcie wolumenów
usuwa także lokalną bazę i magazyn zdjęć.

Testy E2E korzystają z tych danych i nie modyfikują ich. Po przygotowaniu danych
oraz instalacji przeglądarki Playwright można je uruchomić:

```bash
cd web
npx playwright install chromium
npm run test:e2e
```

### Testy rzeczywistego zapisu

Testy `*persistence.spec.ts` tworzą własne konta i rekordy w odizolowanej
instancji na `127.0.0.1:14200`. PostgreSQL i magazyn plików używają pamięci
tymczasowej. Konfiguracja pozostawia dane demonstracyjne na porcie 4200 osobno.
Konfiguracja testowa tworzy także konto administratora Barkly używane przez
scenariusz dezaktywacji i ponownej aktywacji kont. Usługi tej instancji są
dostępne wyłącznie przez lokalny port 14200.

Z katalogu głównego repozytorium:

```bash
docker compose -f infra/docker-compose.yml build api web
docker compose -p barkly-e2e-isolated -f infra/docker-compose.yml -f infra/local-demo/docker-compose.e2e.yml up -d --no-build
```

Po uruchomieniu API i zainstalowaniu Chromium dla Playwright:

```bash
cd web
BARKLY_E2E_URL=http://127.0.0.1:14200 npm run test:e2e -- persistence.spec.ts
```

Aby zamknąć instancję testową, wykonaj z katalogu głównego:

```bash
docker compose -p barkly-e2e-isolated -f infra/docker-compose.yml -f infra/local-demo/docker-compose.e2e.yml down
```
