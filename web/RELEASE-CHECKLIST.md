# Barkly web — checklista gotowości do wydania

Zakres: responsywna aplikacja webowa. Natywne aplikacje Android i iOS pozostają poza zakresem.

Legenda: `[x]` sprawdzone w kodzie lub poleceniem, `[ ]` wymaga weryfikacji przed wydaniem,
`[?]` wymaga decyzji produktowej albo konfiguracji poza samym frontendem.

## Stan po audycie

- [x] Trasy obejmują konto, społeczność, katalog psów, profile psów, szkoły, zajęcia, kalendarz,
      profil, zapisane treści, powiadomienia, współdzielony dostęp, pulpit szkoły i administrację.
- [x] Główne ścieżki opiekuna, współopiekuna i administratora szkoły mają widoki, formularze i
      obsługę odpowiedzi API; ścieżki pokryte testami działają z odświeżonym API demo.
- [x] `npm run build` przechodzi po ostatnich zmianach.
- [x] `npm run format:check` przechodzi.
- [x] Testy jednostkowe: **49 plików, 256 testów zaliczonych**. Obejmują przywracanie fokusu po
      zamknięciu dialogu i automatyczne
      wznawianie przewijania społeczności, ponawianie stronicowania oraz odzyskiwanie po błędzie
      odwołania zapisu.
- [x] Testy Playwright: **62 scenariusze aplikacji zaliczone na 4200** oraz **10 scenariuszy
      z rzeczywistym API i bazą na odizolowanej instancji na 14200**.
      Wcześniejsza utrata sesji po logowaniu nie powtórzyła się w trzech przebiegach testu
      widoków, który sprawdza teraz również stan logowania i aktualną trasę.
- [x] Testy API: **97 zaliczonych, 1 pominięty**; `checkJavaFormat` przechodzi.
- [x] Automatyczna kontrola poziomego overflow kluczowych tras przy szerokościach 360, 390, 768,
      1024 i 1440 px przechodzi.
- [x] Wizualnie sprawdzone zrzuty strony gościnnej na telefonie, konta na desktopie i katalogu
      zajęć na desktopie.
- [x] Porównano z makietami zrzuty katalogów zajęć i szkół oraz kalendarza przy 360 i 1440 px.
      Mobilne filtry zajęć można zwinąć, karta szkoły pokazuje zdjęcie obok opisu, a wszystkie
      widoki kalendarza mieszczą się bez przewijania poziomego.
- [x] Wizualnie sprawdzono przy 360 i 1440 px katalog szkół gościa, kalendarz opiekuna, wspólny
      dostęp współopiekuna, pulpit administratora szkoły i panel administratora Barkly. Te widoki
      sprawdzono pod kątem przewijania poziomego przy 360, 390, 768, 1024 i 1440 px.
- [x] Przejrzano reprezentatywne widoki pięciu ról w aktualnym Chromium przy 360 i 1440 px
      podczas przechodzenia ich kluczowych ścieżek klawiaturą.
- [x] Odświeżono lokalne kontenery `web` i `api`; testy Playwright przeszły bezpośrednio przez
  nginx na `http://localhost:4200` i aktualne API. Schemat bazy jest na wersji 34.

## Odbiór poprawek z 22 grudnia

- [x] Kalendarz szkoły, cykle dzienne, edycja i odwoływanie serii, prywatne blokady czasu oraz wiadomość przy odwołaniu sprawdzone na odizolowanej bazie na porcie 14200.
- [x] Sprawdzono rzeczywisty zapis subskrypcji, listę subskrybowanych szkół, publikacje, a także ponowienie i anulowanie subskrypcji w przeglądarce.
- [x] Obejrzano widok kalendarza i społeczności przy 1440 i 360 px; zweryfikowano brak przewijania poziomego całej strony.
- [x] 256 dotychczasowych testów jednostkowych webu i dwa dodatkowe testy powtarzania przeszły. Testy API i formatowanie Java również przeszły.
- [x] Zestaw 64 scenariuszy demo przeszedł po ponowieniu trzech przypadków, których terminy demo minęły. Odświeżono terminy skryptem seed.
- [x] Aktualny build działa lokalnie przez nginx na 4200 z migracjami V35–V36. Build przeszedł z ostrzeżeniami o niewielkim przekroczeniu budżetu rozmiaru CSS i bundla początkowego.

## Blokery przed wydaniem

- [x] Uruchomić testy jednostkowe i naprawić wykryte regresje.
- [x] Uruchomić Playwright na środowisku demo z aktualnym kodem i API, także po odświeżeniu
      kontenerów na porcie 4200.
- [x] Przy 360 i 1440 px sprawdzono wyszukiwanie i powrót do katalogu szkół jako gość, widok
      tygodnia i otwieranie zapisanych jako opiekun, edycję profilu psa jako współopiekun,
      wybór szkoły i edytor artykułu jako administrator szkoły oraz wyszukiwanie i dialog edycji
      konta jako administrator Barkly.
- [x] Sprawdzić brak poziomego przewijania na kluczowych trasach przy szerokościach 360, 390, 768,
      1024 i 1440 px.
- [x] Sprawdzono menu, dialogi, kalendarz, formularze i długie treści na telefonie i komputerze.
      Test układu uwzględnia też rozmiary pośrednie.
- [x] Scenariusze głównych przepływów obejmują odpowiedzi błędów API, puste wyniki, ładowanie
      i ponawianie. Zakres poszczególnych przepływów jest opisany poniżej.
- [x] Dodać wspólne wylogowanie po odpowiedzi 401 dla aktywnej sesji i komunikat ponownego
      logowania; test jednostkowy potwierdza, że błędne dane logowania nie wylogowują użytkownika.
- [x] W kluczowych ścieżkach sprawdzono etykiety, komunikaty błędów i stany aktywne przy obsłudze
      klawiaturą. Testy obejmują nazwy kontrolek i linków, fokus po Escape w obu menu, pułapkę fokusu
      i powrót fokusu w dialogu.
- [x] Sprawdzono użycie Tab, Enter i Escape w menu profilu na desktopie i menu „Więcej” przy 390 px.
- [x] Po wybraniu bieżącej strony fokus wraca do przycisku menu. Po wybraniu innej strony fokus
      przechodzi do głównej treści. Sprawdzono oba przypadki w obu menu.
- [x] Przy 360 px sprawdzono, że otwarty dialog formularza zajęć blokuje przewijanie w tle. Treść
      dialogu można przewijać, a po zamknięciu znów można przewijać stronę.
- [x] Przy 360 px sprawdzono ponowienie zdjęcia w galerii klawiaturą i zamykanie klawiszem Escape.
      Fokus zostaje w galerii podczas ponawiania. Po zamknięciu wraca do przycisku albo do podglądu,
      gdy zdjęcie przycisku jest niedostępne. Pod otwartym podglądem strona się nie przewija.
- [x] Kalendarz przy 360 px utrzymuje fokus podczas ponawiania po HTTP 503. Sprawdzono ponowny błąd,
      stan ładowania oraz pusty wynik w tym samym tygodniu.
- [x] W kalendarzu przy 360 px skrót „Zobacz wszystkie” przenosi fokus do przycisku „Nadchodzące”.
      Tab prowadzi dalej do karty rezerwacji z widocznym fokusem, a Enter otwiera zajęcia.
      Długie nazwy psa i zajęć mieszczą się bez przewijania poziomego.
- [x] Wizualnie sprawdzono kartę rezerwacji, obrys fokusu i przycisk odwołania przy 360, 768 i 1440 px.
- [x] Przy 360 px ponowiono pobranie starszych powiadomień klawiaturą po HTTP 503. Test potwierdza
      żądanie tej samej strony, zachowane wyniki i frazę wyszukiwania oraz fokus podczas ładowania.
- [x] Przy 360 px powtórzono oznaczenie powiadomienia jako przeczytanego po HTTP 503. Po zapisie
      fokus przechodzi do linku na karcie lub do filtra „Nieprzeczytane”, gdy karta znika z listy.
- [x] Przy 360 px skrót „Ustawienia” otwiera ustawienia na stronie powiadomień. Pobieranie ustawień
      i zapis przypomnień można ponowić klawiaturą po błędzie. Akcja „Oznacz wszystkie jako
      przeczytane” zachowuje fokus po błędzie i po zapisie.
- [x] Przy 360 px skrót „Przejdź do treści” pozostaje na bieżącej stronie. Skróty między logowaniem
      i rejestracją zachowują adres powrotu i wpisany e-mail. Dokument deklaruje język polski.
- [x] Przy 360 px sprawdzono ponowienie klawiaturą w katalogu psów, publikacjach na profilu psa,
      polecanych artykułach i wydarzeniach na stronie głównej. Fokus zostaje w danej części ekranu,
      a ponowienie pobrania wydarzeń zachowuje linki związane z kontem.
- [x] Przy 360 px profil szkoły można ponownie wczytać po HTTP 503. Dla HTTP 404 wyświetla się
      informacja o niedostępnym profilu. Powrót do katalogu zachowuje frazę i miejscowość.
- [x] Przyciski „Przyjmij” i „Odrzuć” mieszczą całe etykiety przy 360 px. Przyjęcie zaproszenia
      po błędzie API sprawdzono klawiszem Enter. Fokus zostaje na przycisku w trakcie żądania
      i po błędzie, a po przyjęciu przechodzi do nagłówka listy. Kolejne naciśnięcie Enter w trakcie
      żądania nie wysyła go ponownie.
- [x] Po logowaniu przy 360 px „Wspólny dostęp” otwiera się od góry, nagłówek jest widoczny,
      a fokus przechodzi do głównej treści.
- [x] Przy 360 i 1440 px sprawdzono czyszczenie wyszukiwania klawiszem Enter w katalogach szkół,
      zajęć i artykułów. Fokus wraca do pola, a czyszczenie frazy w katalogu szkół zachowuje miasto.
- [x] Lokalne API używa `Europe/Warsaw`. Sprawdzono, że katalog nadchodzących zajęć pomija
      terminy wyświetlane przez przeglądarkę jako zakończone.
- [x] Przy 360 px każdą sekcję profilu opiekuna można ponowić niezależnie po błędzie API.
      Sprawdzono fokus na nagłówkach psów, rezerwacji i publikacji oraz komunikaty pustych wyników.
      W „Moich psach” sprawdzono ponowienie listy i zawijanie długiego adresu w opisie.
- [x] Przy 360 px sprawdzono fokus i odczytywalne opisy błędów pól logowania i rejestracji,
      w tym zajęty adres e-mail. Ponowienie logowania klawiaturą po HTTP 503 zachowuje wpisane
      dane i adres powrotu.
- [x] Przy 360 px przycisk „Wypełnij formularz” mieści się w całości w mobilnym panelu zapisu
      także na koncie bez psa. Test na oddzielnej bazie potwierdził otwarcie formularza, powrót
      po wygaśnięciu sesji i zapis w kalendarzu po odświeżeniu.
- [x] Zbudować produkcyjny bundle oraz obraz web; lokalny nginx przekazuje `/api/` do aktualnego
      backendu i obsługuje trasy Angulara.
- [x] Na publicznym demo zweryfikowano TLS, odpowiedź HTML strony głównej i odpowiedzi JSON
      publicznego API pod tym samym adresem. Demo serwuje inny bundle niż lokalny build.
- [ ] Po wdrożeniu nowego buildu ponownie sprawdzić HTTPS i proxy oraz przejść logowanie,
      publiczny odczyt i rzeczywisty zapis na koncie testowym. Zweryfikować zgodność strefy
      czasowej API i przeglądarki przy przejściu terminu z nadchodzącego do zakończonego.

## Przepływy do odbioru

- [x] Gość: wejście na stronę, katalogi, artykuł, rejestracja i logowanie z powrotem do artykułu.
      Sprawdzono na odizolowanej instancji, także przy 360 px.
- [x] Opiekun: rejestracja/logowanie, dodanie i edycja psa, publikacja, komentarz, reakcja, zapisane
      elementy i paginacja/scrolowanie społeczności.
- [x] Przy 360 px przewinięcie społeczności automatycznie pobiera kolejną stronę wpisów.
      Test na osobnej bazie sprawdza 21 wpisów, błąd HTTP 503 na drugiej stronie, zachowanie
      pierwszych 20 wpisów i ponowienie tej samej strony klawiaturą.
- [x] Opiekun: zapis na zajęcia, oczekiwanie na potwierdzenie, potwierdzenie i odrzucenie przez
      trenera, kalendarz i powiadomienia.
- [x] Opiekun: zapis subskrypcji szkoły i wyświetlanie zajęć z tej szkoły w społeczności.
- [x] Przejście od subskrypcji do ogłoszenia po ponowieniu sprawdzone w przeglądarce.
      Test symuluje zapis subskrypcji i odpowiedzi listy szkoleń.
- [x] Edytor szkolnego artykułu pokazuje podgląd, zachowuje treść po błędzie zapisu i umożliwia
      ponowienie na ekranie 360 px. Test przechwytuje publikację.
- [x] Publikacja wpisu, komentarz i reakcja sprawdzone przy 360 px, wraz z ponawianiem po błędzie
      i zawijaniem długiego adresu w treści. Test przechwytuje zapisy.
- [x] W katalogach przy 360 px sprawdzono przywracanie wyszukiwania po powrocie ze szczegółów:
      frazę, miejscowość szkół i zakres terminów zajęć.
- [x] Katalog artykułów ponawia pobranie tej samej strony po błędzie. Przy 360 px sprawdzono
      zachowanie wyników, frazy i fokusu klawiatury.
- [x] Edycję nazwy profilu sprawdzono klawiaturą przy 360 px, w tym opis błędu walidacji,
      ponowienie zapisu po błędzie API i powrót fokusu po zapisie oraz anulowaniu.
- [x] W widoku „Zapisane” przy 360 px sprawdzono niezależne ponawianie stron po błędach API,
      zachowanie wcześniej pobranych wyników i pusty stan kategorii.
- [x] Przy 360 px sprawdzono usuwanie zapisanej szkoły klawiaturą, powrót karty po błędzie
      i fokus na aktywnym filtrze przy obu próbach. Test przechwytuje żądania usunięcia.
- [x] Na osobnej bazie przy 360 px dodano artykuł do zapisanych i usunięto go z listy.
      Obie zmiany potwierdzono po odświeżeniu strony.
- [x] Na odizolowanej instancji z prawdziwym API i bazą sprawdzono zapis na zajęcia, obie decyzje
      trenera, kalendarz i powiadomienia. Drugi scenariusz sprawdza akceptację współopieki, zapis
      subskrypcji, publikację artykułu i wpisu oraz ich odczyt po odświeżeniu.
- [x] Decyzja o zapisie nie zmienia widoku innego treningu, a nieudane potwierdzenie można ponowić.
      Test przeglądarkowy przechwytuje zapis decyzji.
- [x] Na osobnej bazie utworzono i edytowano profil psa przez formularz. Sprawdzono wysłanie
      i przyjęcie zaproszenia, dostęp współopiekuna do edycji oraz dostęp właściciela do
      zarządzania współopiekunami i usuwania psa. Komentarz i reakcję odczytano po odświeżeniu.
- [x] Przy 360 px sprawdzono powiązanie komunikatów z błędnym imieniem i datą urodzenia psa.
      Po błędzie API formularz zachowuje dane i umożliwia ponowienie zapisu klawiaturą.
- [x] Administrator szkoły: profil szkoły, zajęcia jednorazowe i cykliczne, zapisy, artykuły oraz
      wybór szkoły na pulpicie.
- [x] Przy 360 px sprawdzono wysyłkę powiadomienia do subskrybentów po symulowanym HTTP 503.
      Potwierdzenie zachowuje treść i fokus, a po udanym ponowieniu fokus wraca do pola wiadomości.
- [x] Przy 360 px sprawdzono historię powiadomień szkoły i wiadomości treningu. Po HTTP 503
      ponowienie pobiera tę samą starszą stronę i zachowuje wyświetlone wiadomości.
- [x] W przeglądarce sprawdzono konfigurację cyklu na telefonie, wybór zakresu edycji/odwołania
      serii i potwierdzanie oczekującego zapisu. Żądania mutujące w tych scenariuszach są
      przechwytywane, by nie zmieniać danych demo.
- [x] Pulpit szkoły przy 360 px zachowuje wybór i fokus klawiatury przy błędzie pobierania danych
      oraz ponawia żądanie dla wybranej szkoły.
- [x] Na osobnej bazie przy 360 px sprawdzono wybór szkoły po odświeżeniu pulpitu, utworzenie
      trzech cotygodniowych terminów oraz edycję i odwołanie drugiego i trzeciego terminu.
      Pierwszy pozostał dostępny, a stary link do odwołanego terminu prowadzi do komunikatu
      z powrotem do katalogu zajęć. Formularz przenosi fokus do pierwszego błędnego pola.
- [x] Przy 360 px sprawdzono edycję profilu szkoły klawiaturą, komunikat walidacji,
      zachowanie danych po błędzie API i ponowienie zapisu. Na osobnej bazie potwierdzono
      publiczny odczyt nowej nazwy, adresu i oferty po odświeżeniu.
- [x] Przy 360 px ponowiono publikację jednorazowych zajęć klawiaturą po błędzie API.
      Na osobnej bazie potwierdzono pojedynczy wynik w katalogu i jedno powiadomienie
      dla subskrybenta po odświeżeniu.
- [x] Test jednostkowy panelu Barkly potwierdza ponowne pobranie bieżącej strony po zmianie statusu,
      tak aby aktywne filtry i licznik kont nie pokazywały nieaktualnych wyników.
- [x] Administrator Barkly: filtrowanie użytkowników, zmiana roli i dezaktywacja konta sprawdzone
      w przeglądarce na desktopie i przy 360 px; żądania API są przechwytywane i nie zmieniają
      danych demo.
- [x] Przy 360 px sprawdzono ponowienie zapisu klawiaturą po HTTP 503 z zachowaniem roli, statusu
      i fokusu. Gdy odświeżenie podsumowania zwróci HTTP 503, panel oznacza zachowane dane jako
      potencjalnie nieaktualne. Ponowienie odświeża liczniki i zachowuje filtr listy.
- [x] Przy 360 px sprawdzono ponowienie drugiej strony listy klawiaturą po HTTP 503.
      Panel zachowuje ostatnie wyniki, także po otwarciu i zamknięciu edycji konta.
      Ponowienie wysyła zastosowane filtry i przenosi fokus do obszaru wyników.
- [x] Administrator Barkly: na odizolowanej instancji sprawdzono dezaktywację i reaktywację
      przez panel przy 360 px, unieważnienie sesji opiekuna oraz odzyskanie możliwości logowania.

## Luki i decyzje poza zwykłym dopracowaniem UI

- [?] Google OAuth jest celowo widoczny jako niedostępny. Jeśli ma być wymagany na premierę,
  potrzebuje konfiguracji dostawcy, backendu i osobnego odbioru; nie jest uwzględniony w estymacji
  frontendu poniżej.
- [?] W kodzie frontendu nie znaleziono przepływu odzyskiwania hasła ani weryfikacji e-mail.
  Trzeba ustalić, czy są wymagane w pierwszej wersji.
- [x] Nieznane adresy pokazują pomocną stronę 404 z drogą powrotu.
- [x] Po utracie sesji edytor artykułu i formularz ręcznej rezerwacji odzyskują wpisane dane
      po zalogowaniu na to samo konto w tej samej karcie. Szkic jest przechowywany w pamięci karty,
      a publikacja i rezerwacja wymagają ponownego potwierdzenia. Obie ścieżki sprawdzono przy
      360 px z rzeczywistym API, wraz z fokusem przy błędzie rezerwacji i zawijaniem długiego
      adresu w artykule. Pozostałe formularze wracają do widoku wskazanego przez adres logowania.

## Pozostałe prace przed wydaniem

Lokalny odbiór kluczowych ścieżek obecnego zakresu zakończono w Chromium. Pozostały **2–4 godziny**
na wdrożenie i odbiór nowego buildu po zatwierdzeniu wydania i uzyskaniu potrzebnego dostępu.
Na obecnym demo sprawdzono odczytowo TLS i publiczne API. Logowanie i zapis na koncie testowym
pozostają do potwierdzenia po wdrożeniu.

- [x] Na odizolowanej bazie PostgreSQL uruchomiono aktualnie wdrożony obraz API (`277fa37`),
      utworzono zajęcia i zapis na schemacie V30, a następnie uruchomiono nowy obraz.
      Flyway zastosował V31–V34. Zapis istniejący przed migracją zachował termin i otrzymał status
      `CONFIRMED`, a nowy zapis otrzymał `PENDING`.
- [x] Wartości Helm publicznego demo ustawiają `TZ=Europe/Warsaw` dla API. W lokalnej próbie
      z tą strefą katalog pominął zakończone zajęcia i zwrócił nadchodzący termin.
- [x] Poprzedni obraz API wystartował z bazą na V34, a zalogowany opiekun odczytał oba zapisy.
      Cofnięcie obrazu pozostawia migracje Flyway w bazie.

Google OAuth, odzyskiwanie hasła, weryfikacja e-mail i aplikacje natywne wymagają osobnego zakresu
i estymacji.
