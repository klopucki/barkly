#!/usr/bin/env python3
"""Populate only local Barkly demo accounts through the public HTTP API.

Requires the Python requests package. Re-running preserves existing data and
adds missing demo records; it never deletes or edits other accounts' records.
"""

import sys
from datetime import datetime, timedelta
from pathlib import Path

import requests

BASE = "http://127.0.0.1:4200"
PASSWORD = "BarklyDemo2026!"
ROOT = Path(__file__).resolve().parents[2]
FALLBACK = ROOT / "web/public/images/barkly-hero-dog.png"
PHOTOS = [
    ROOT / "zdjecia-barkly" / name
    for name in ("pies-na-lace.png", "spacer-z-psem.png", "trening-psa.png")
]
PHOTOS = [path if path.is_file() else FALLBACK for path in PHOTOS]
SCHOOLS = [
    ("Demo · Psia Przystań", "Warszawa, ul. Leśna 5"),
    ("Demo · Dobry Trop", "Kraków, ul. Parkowa 12"),
    ("Demo · Wspólny Krok", "Wrocław, ul. Zielona 8"),
]
DOGS = [
    ("Figa Demo", "Kundelek", "Suczka"),
    ("Milo Demo", "Golden retriever", "Pies"),
    ("Luna Demo", "Border collie", "Suczka"),
    ("Pixel Demo", "Beagle", "Pies"),
    ("Nela Demo", "Labrador", "Suczka"),
    ("Borys Demo", "Kundelek", "Pies"),
]
ARTICLES = [
    (
        "Demo · Spokojny spacer krok po kroku",
        "<p>Dobry spacer to czas na węszenie, odpoczynek i wspólne odkrywanie okolicy.</p>"
        "<h2>Znajdźcie własny rytm</h2>"
        "<p>Obserwuj psa i daj mu chwilę na poznanie nowego miejsca.</p>",
    ),
    (
        "Demo · Jak przygotować się do pierwszych zajęć?",
        "<p>Weź wodę, ulubione smakołyki i wygodną smycz. Daj sobie oraz psu czas "
        "na oswojenie się z nowym miejscem.</p>",
    ),
]
TRAININGS = (
    "Demo · Spokojny spacer",
    "Demo · Podstawy współpracy",
    "Demo · Zabawy węchowe",
    "Demo · Spotkanie dla szczeniąt",
)


class Client:
    def __init__(self):
        self.session = requests.Session()
        self.csrf()

    def csrf(self):
        response = self.session.get(BASE + "/api/auth/csrf", timeout=20)
        response.raise_for_status()
        self.session.headers["X-XSRF-TOKEN"] = self.session.cookies.get("XSRF-TOKEN", "")

    def call(self, method, path, **kwargs):
        response = self.session.request(method, BASE + path, timeout=60, **kwargs)
        if not response.ok:
            raise RuntimeError(
                f"{method} {path}: HTTP {response.status_code}: {response.text[:300]}"
            )
        return response.json() if response.content else None

    def login(self, email, name, role):
        response = self.session.post(
            BASE + "/api/auth/register",
            json={"email": email, "password": PASSWORD, "displayName": name, "role": role},
            timeout=20,
        )
        if response.status_code not in (200, 201, 409):
            raise RuntimeError(
                f"Rejestracja {email}: HTTP {response.status_code}: {response.text[:200]}"
            )
        self.csrf()
        self.call("POST", "/api/auth/login", json={"email": email, "password": PASSWORD})
        self.csrf()

    def image(self, method, path, photo, **data):
        with photo.open("rb") as image:
            return self.call(
                method,
                path,
                files={"image": (photo.name, image, "image/png")},
                data=data,
            )


def upcoming(training):
    return datetime.fromisoformat(training["startAt"]) > datetime.now()


def main():
    owner = Client()
    owner.login("szkola@demo.barkly.invalid", "Marta Demo", "SCHOOL_ADMIN")
    user = Client()
    user.login("opiekun@demo.barkly.invalid", "Ania Demo", "USER")
    schools = {school["name"]: school for school in owner.call("GET", "/api/my/schools")}
    training_list = owner.call("GET", "/api/trainings")
    created_schools = []

    for i, (name, address) in enumerate(SCHOOLS):
        school = schools.get(name)
        if not school:
            school = owner.call(
                "POST",
                "/api/schools",
                json={
                    "name": name,
                    "address": address,
                    "description": "Pracujemy spokojnie, z uważnością na potrzeby psa i jego opiekuna.",
                    "activities": "Spacery socjalizacyjne, zajęcia indywidualne i grupowe.",
                    "pricing": "Szczegóły cen znajdziesz przy zajęciach.",
                    "history": "Tworzymy przyjazne miejsce do wspólnej nauki.",
                },
            )
        if not school.get("profileImageKey"):
            image = owner.image(
                "POST", f"/api/schools/{school['id']}/images", PHOTOS[i], gallery="true"
            )
            school = owner.call(
                "PUT", f"/api/schools/{school['id']}/profile-image/{image['id']}"
            )
        created_schools.append(school)
        articles = owner.call("GET", f"/api/my/schools/{school['id']}/news")
        for title, content in ARTICLES:
            existing = next((article for article in articles if article["title"] == title), None)
            illustrated = (
                f'<img src="/api/training-images/{school["profileImageKey"]}" alt="">'
                + content
            )
            if not existing:
                owner.call(
                    "POST",
                    f"/api/schools/{school['id']}/news",
                    json={"title": title, "content": illustrated, "active": True},
                )
            elif existing["content"] == content:
                # Upgrade only the original demo text, never user-edited articles.
                owner.call(
                    "PUT",
                    f"/api/news/{existing['id']}",
                    json={"title": title, "content": illustrated, "active": existing["active"]},
                )
        for j, title in enumerate(TRAININGS):
            if any(
                training["schoolId"] == school["id"]
                and training["title"] == title
                and upcoming(training)
                for training in training_list
            ):
                continue
            start = (datetime.now() + timedelta(days=3 + i * 4 + j * 7)).replace(
                hour=10 + j, minute=0, second=0, microsecond=0
            )
            training = owner.call(
                "POST",
                "/api/trainings",
                json={
                    "schoolId": school["id"],
                    "title": title,
                    "trainerName": "Marta Demo",
                    "startAt": start.isoformat(),
                    "durationMinutes": 60 + 15 * j,
                    "capacity": 8 + j,
                    "description": "Kameralne zajęcia dla psów i opiekunów. Pracujemy "
                    "w przyjaznej atmosferze, z przerwami na odpoczynek.",
                    "eventKind": "TRAINING",
                    "priceMode": "PAID",
                    "price": 70 + 10 * j,
                    "locationAddress": address,
                },
            )
            owner.image(
                "PUT", f"/api/trainings/{training['id']}/image", PHOTOS[(i + j) % len(PHOTOS)]
            )
            training_list.append(training)

    dogs = {dog["name"]: dog for dog in user.call("GET", "/api/my/dogs")}
    for i, (name, breed, sex) in enumerate(DOGS):
        dog = dogs.get(name)
        if not dog:
            dog = user.call(
                "POST",
                "/api/dogs",
                json={
                    "name": name,
                    "breed": breed,
                    "sex": sex,
                    "birthDate": f"{2020 + i % 4}-05-12",
                    "description": "Lubi spokojne spacery, zabawy węchowe i poznawanie nowych miejsc.",
                    "visibility": "PUBLIC",
                },
            )
        if not dog.get("images"):
            user.image(
                "POST", f"/api/dogs/{dog['id']}/images", PHOTOS[i % len(PHOTOS)],
                visibility="PUBLIC",
            )
        dogs[name] = dog

    school_user = owner.call("GET", "/api/auth/me")
    for name in ("Figa Demo", "Luna Demo"):
        dog = dogs[name]
        members = user.call("GET", f"/api/access/dogs/{dog['id']}")
        if not any(member["inviteeId"] == school_user["id"] for member in members):
            user.call(
                "POST",
                f"/api/access/dogs/{dog['id']}",
                json={"email": "szkola@demo.barkly.invalid"},
            )
    invitations = owner.call("GET", "/api/access/invitations")
    figa_invitation = next(
        (
            invitation
            for invitation in invitations
            if invitation["type"] == "DOG" and invitation["resourceId"] == dogs["Figa Demo"]["id"]
        ),
        None,
    )
    if figa_invitation:
        owner.call("POST", f"/api/access/dog-invitations/{figa_invitation['id']}/accept", json={})

    posts = user.call("GET", "/api/dog-posts?mine=true")
    for i, (name, _, _) in enumerate(DOGS):
        texts = (
            f"Demo: {name} odkrywa dziś nową trasę spacerową. "
            "Jakie miejsca polecacie na spokojny spacer?",
            f"Demo: Mały trening i dużo radości — {name} ćwiczy skupienie "
            "wśród nowych zapachów.",
        )
        for content in texts:
            if any(post["content"] == content for post in posts):
                continue
            photo = PHOTOS[i % len(PHOTOS)]
            with photo.open("rb") as image:
                post = user.call(
                    "POST",
                    "/api/dog-posts",
                    data={"dogId": str(dogs[name]["id"]), "content": content},
                    files={"image": (photo.name, image, "image/png")},
                )
            posts.append(post)

    demo_dog_ids = {dog["id"] for dog in dogs.values()}
    for post in owner.call("GET", "/api/dog-posts"):
        if post["dogId"] not in demo_dog_ids or not post["content"].startswith("Demo:"):
            continue
        if post.get("myReaction") is None:
            owner.call(
                "PUT", f"/api/dog-posts/{post['id']}/reaction", json={"reactionType": "PAW"}
            )
        comment_text = "Demo: Świetny pomysł na wspólny czas! 🐾"
        comments = owner.call("GET", f"/api/dog-posts/{post['id']}/comments")
        if not any(comment["mine"] and comment["content"] == comment_text for comment in comments):
            owner.call(
                "POST", f"/api/dog-posts/{post['id']}/comments", json={"content": comment_text}
            )

    mine = user.call("GET", "/api/my/bookings")
    for i, (name, _, _) in enumerate(DOGS[:3]):
        dog = dogs[name]
        training = next(
            item for item in training_list
            if item["schoolId"] == created_schools[i]["id"]
            and item["title"] == TRAININGS[0]
            and upcoming(item)
        )
        if not any(
            booking["trainingId"] == training["id"] and booking.get("dogId") == dog["id"]
            for booking in mine
        ):
            user.call("POST", f"/api/trainings/{training['id']}/bookings/dogs/{dog['id']}")
    for school in created_schools:
        user.call("PUT", f"/api/favorites/school/{school['id']}")

    print("Gotowe: 3 szkoły, co najmniej 12 zajęć, 6 artykułów, 6 psów, 12 historii i zapisy demo.")
    print("Opiekun: opiekun@demo.barkly.invalid")
    print("Szkoła: szkola@demo.barkly.invalid")
    print("Hasło obu kont: " + PASSWORD)


if __name__ == "__main__":
    try:
        main()
    except (requests.RequestException, RuntimeError) as error:
        print(f"Nie udało się dokończyć danych demo: {error}", file=sys.stderr)
        sys.exit(1)
