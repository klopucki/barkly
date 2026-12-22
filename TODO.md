# Przebudowa Barkly web

Zakres tego etapu obejmuje web na komputerze i telefonie. Aplikacje Android i iOS mają osobny etap. Makiety są punktem odniesienia, a późniejsze ustalenia mają pierwszeństwo. W społeczności publikacje, artykuły i wiadomości dla kursantów tworzą jedną listę według daty publikacji. Nadchodzące zajęcia i ostatnie artykuły są w bocznym panelu. Kalendarz pozostaje dostępny ze ścieżki zajęć i zapisów. Przycisk Google pozostaje nieaktywny do czasu integracji.

## Prace do wydania

- [x] Usunąć cennik z profilu szkoły i formularza edycji.
- [x] Dodać kalendarz szkoły z widokiem dnia, tygodnia i miesiąca, filtrem trenera, dostępnymi miejscami i prywatnymi blokadami czasu.
- [x] Rozszerzyć cykle zajęć o powtarzanie codziennie, co miesiąc, wybrane dni tygodnia oraz koniec według daty.
- [x] Dodać opcjonalną wiadomość dla zapisanych uczestników przy odwołaniu zajęć.
- [x] Dodać listę subskrybowanych szkół z możliwością anulowania subskrypcji.
- [x] Usunąć karty zajęć z głównego feedu społeczności, przenieść odkrywanie aktywności pod lewe menu i dodać ostatnie artykuły w prawym panelu.
- [x] Zmniejszyć odstępy i rozmiar największych elementów na desktopie.

- [x] Społeczność: wznowić automatyczne przewijanie, gdy po pobraniu strony znacznik nadal jest widoczny.
- [x] Administracja: ponowić pobranie właściwej strony po błędzie i wrócić na ostatnią dostępną stronę, jeśli filtr stracił wyniki.
- [x] Kalendarz i powiadomienia: sprawdzić ponawianie pobierania i zachowanie po błędzie odwołania zapisu.
- [x] Katalog zajęć: umieścić skrót kalendarza obok nadchodzących zajęć i ponawiać pobranie tej samej strony po błędzie.
- [x] Katalog szkół: obsłużyć Enter w wyszukiwaniu, zachować pozostałe filtry przy czyszczeniu frazy i ponawiać pobranie tej samej strony.
- [x] Kalendarz: zachować fokus po wyborze dnia klawiaturą oraz datę i widok przy powrocie ze szczegółów treningu.
- [x] Współopieka: sprawdzić w przeglądarce przy 360 px ponowienie przyjęcia zaproszenia po błędzie API.
- [x] Społeczność: pobierać i ponawiać ogłoszenia o szkoleniach, artykuły i wiadomości dla kursantów niezależnie.
- [x] Sprawdzić w przeglądarce przejście od subskrypcji szkoły do ogłoszenia w społeczności po błędzie pobierania, z symulowanym zapisem i ogłoszeniem.
- [x] Edytor artykułu: nadać nazwy dostępności polu treści i formatowaniu oraz sprawdzić podgląd i ponowienie zapisu na ekranie 360 px.
- [x] Społeczność: chronić nowo opublikowany wpis przed starszą odpowiedzią listy i sprawdzić wpis, długą treść, komentarz oraz reakcję przy 360 px.
- [x] Katalogi: przywracać frazę, miejscowość i zakres terminów po powrocie ze szczegółów i po użyciu przycisku Wstecz.
- [x] Zapisy: izolować odpowiedź na decyzję trenera od innych zajęć i sprawdzić ponowienie potwierdzenia po błędzie.
- [x] Porównać katalogi i kalendarz z makietami przy 360 i 1440 px. Skrócić układ filtrów zajęć, umieścić zdjęcie obok opisu szkoły i powiększyć obszar wyboru dnia w kalendarzu.
- [x] Formularz rezerwacji: po próbie wysłania przenieść fokus do pierwszego błędnego pola i powiązać licznik znaków z polem notatek.
- [x] Dialogi: przywrócić fokus po zamknięciu, także gdy przycisk otwierający zniknął z widoku.
- [x] Użyć wspólnego komunikatu z przyciskiem ponowienia w katalogach, społeczności i powiadomieniach.

## Kolejność pozostałych prac

- [x] Przejść rzeczywisty zapis na zajęcia, potwierdzenie i odrzucenie przez trenera, odczyt po odświeżeniu kalendarza oraz powiadomień, na oddzielnej bazie testowej.
- [x] Sprawdzić rzeczywisty zapis i odczyt dla współopieki, subskrypcji szkoły, publikacji wpisu i artykułu.
- [x] Sprawdzić ścieżki gościa i administratora Barkly na rzeczywistym API. Zachować adres treści przy logowaniu z menu i potwierdzić cofnięcie oraz przywrócenie dostępu do konta.
- [x] Sprawdzić wygaśnięcie sesji przy zapisie artykułu i rezerwacji. Przywracać pola po ponownym zalogowaniu na to samo konto i wymagać ponownego potwierdzenia.
- [x] Przy 360 px sprawdzić fokus i opis błędu formularza rezerwacji oraz zawijanie długiego adresu w przywróconym artykule.
- [x] Na osobnej bazie sprawdzić tworzenie i edycję profilu psa, wysłanie zaproszenia do współopieki oraz zapis komentarza i reakcji do publikacji.
- [x] Katalog artykułów: po błędzie ponawiać pobranie kolejnej strony, zachowując wyniki i frazę.
- [x] Pulpit szkoły: zachować wybór szkoły i fokus przy pobieraniu danych oraz po błędzie.
- [x] Edycja nazwy profilu: utrzymać fokus podczas zapisu i przy błędzie, a po zamknięciu wrócić do przycisku edycji.
- [x] Zapisane: pobierać kategorie niezależnie i ponawiać tylko nieudaną stronę, zachowując wyniki pozostałych kategorii.
- [x] Zapisane: sprawdzić dodanie i usunięcie artykułu oraz odczyt po odświeżeniu na oddzielnej bazie.
- [x] Panel szkoły: sprawdzić przy 360 px wybór szkoły, utworzenie cyklu oraz edycję i odwołanie wybranego terminu wraz z kolejnymi. Obsłużyć stare linki do odwołanych zajęć.
- [x] Formularz zajęć: po nieudanej walidacji przenieść fokus do pierwszego błędnego pola i powiązać komunikaty z nazwą i terminem.
- [x] Edycja profilu szkoły: powiązać błędy z polami, odblokować ponowienie zapisu po błędzie API i sprawdzić publiczny odczyt po odświeżeniu.
- [x] Zajęcia jednorazowe: sprawdzić przy 360 px ponowienie publikacji z klawiatury, widoczność terminu w katalogu i pojedyncze powiadomienie dla subskrybenta.
- [x] W „Moich psach” przenieść fokus do błędnego pola imienia lub daty urodzenia i sprawdzić ponowienie zapisu klawiaturą przy 360 px.
- [x] Domknąć sekcję przepływów do odbioru. Sprawdzić automatyczne stronicowanie społeczności i ponowienie strony po błędzie na odizolowanej bazie.
- [x] Sprawdzić oba menu klawiaturą i przenieść fokus do głównej treści po zmianie strony.
- [x] Przywrócić fokus do przycisku menu po wybraniu bieżącej strony. Sprawdzić menu profilu i mobilne „Więcej”.
- [x] Zatrzymać przewijanie strony pod otwartym dialogiem. Sprawdzić przewijanie formularza i powrót przewijania strony po zamknięciu przy 360 px.
- [x] Kalendarz przy 360 px: zweryfikować ponawianie ładowania klawiaturą oraz przejście z podsumowania do szczegółów rezerwacji z widocznym fokusem.
- [x] Powiadomienia przy 360 px: sprawdzić ponawianie pobierania starszej strony oraz fokus po błędzie i po oznaczeniu wiadomości jako przeczytanej.
- [x] Sprawdzić skrót do ustawień przypomnień i ponowienie zapisu oraz zbiorcze oznaczanie powiadomień klawiaturą przy 360 px.
- [x] Sprawdzić skrót do treści i przełączanie formularzy konta przy 360 px z zachowaniem adresu powrotu oraz ustawieniem języka dokumentu na polski.
- [x] Sprawdzić mobilny panel rezerwacji przy 360 px bez dodanego psa. Przycisk formularza mieści się w ekranie, a cały zapis działa także po wygaśnięciu sesji.
- [x] We wspólnym dostępie umożliwić wysłanie zaproszenia klawiszem Enter z pola e-mail i sprawdzić wysłanie formularza w teście komponentu.
- [x] We wspólnym dostępie pokazać błędy zaproszenia przy polu e-mail i sprawdzić dostępność komunikatu oraz ponowienie wysyłki.
- [x] We wspólnym dostępie ponawiać pobieranie listy osób dla wybranego profilu. Sprawdzić zachowanie fokusu i stanu pustej listy po ponowieniu.
- [x] Dodać nazwę profilu lub osoby do dostępnych nazw przycisków zaproszeń. Sprawdzić wysyłanie Enterem, ponowienie po błędzie i fokus przy 360 px na lokalnym porcie 4200.
- [x] W „Zapisanych” przenieść fokus z usuwanej karty na aktywny filtr. Przy 360 px sprawdzić usuwanie klawiaturą i przywrócenie karty po błędzie.
- [x] Sprawdzić układ ekranów dla pięciu ról. Przy 360 px poprawić szerokość przycisków zaproszenia, fokus po ponowieniu żądań w katalogu i na profilach oraz zawijanie długich tytułów polecanych artykułów.
- [x] Rozdzielić ponawianie ładowania wydarzeń i informacji o koncie. Na profilu szkoły rozróżnić chwilowy błąd API i niedostępny profil, zachowując filtry katalogu przy powrocie.
- [x] Po zalogowaniu otwierać „Wspólny dostęp” od góry i przenosić fokus do głównej treści. Zachować fokus podczas przyjmowania zaproszenia i po błędzie, a po usunięciu zaproszenia przenieść go do nagłówka listy.
- [x] Powiązać błędy logowania i rejestracji z polami, przenieść fokus do pierwszego błędnego pola i sprawdzić ponawianie logowania klawiaturą przy 360 px.
- [x] Sprawdzić ponawianie zapisu i odświeżania podsumowania w administracji. Przy błędzie podsumowania oznaczyć zachowane liczniki jako potencjalnie nieaktualne.
- [x] W profilu opiekuna sprawdzić niezależne ponawianie psów, rezerwacji i publikacji klawiaturą przy 360 px. Sprawdzić ponowienie listy w „Moich psach” i zawijanie długiego adresu w opisie.
- [x] W administracji sprawdzić błąd kolejnej strony, zachowane wyniki i ponowienie z zastosowanymi filtrami. Komunikat błędu listy pozostaje po zamknięciu edycji konta.
- [x] Przy 360 px sprawdzić ponawianie wysyłki powiadomienia i pobieranie starszej strony historii szkoły i treningu. Zachować treść, dostępność przycisku i fokus przy odpowiedzi HTTP 503.
- [x] Sprawdzić ponowienie zdjęcia w galerii klawiaturą, powrót fokusu także po błędzie zdjęcia oraz blokadę przewijania tła.
- [x] Sprawdzić kluczowe ścieżki pięciu ról w Chromium przy 360 i 1440 px, w tym wyszukiwanie i powrót z wyników, kalendarz, współopiekę oraz edycję i zamykanie dialogów.
- [x] Ujednolicić czyszczenie pól wyszukiwania w katalogach. Przy 360 i 1440 px sprawdzić powrót fokusu do pola i zachowanie innych filtrów.
- [x] Ujednolicić strefę czasową lokalnego API i przeglądarki podczas odbioru terminów. Sprawdzić, czy lista nadchodzących zajęć pomija zakończone pozycje.
- [x] Sprawdzić odczytowo HTTPS, proxy i publiczne API aktualnie wdrożonego demo.
- [ ] Po zatwierdzeniu i wdrożeniu nowego buildu zweryfikować go w środowisku docelowym, zgodnie z [checklistą wydania](web/RELEASE-CHECKLIST.md).
