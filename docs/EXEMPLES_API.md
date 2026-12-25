# Exemples de réponses de l'API

Ces exemples ont été **produits en appelant le vrai code de l'API** (mêmes routes, mêmes règles, scénario d'une boutique fictive). Seules les valeurs changent d'un appel à l'autre : identifiants, horodatages (millisecondes), jetons. **Les noms et les types des champs sont exacts.** Le contrat complet (toutes les routes, tous les codes d'erreur) est dans [`API.md`](API.md) ; le parcours écran par écran dans [`GUIDE_FRONTEND.md`](GUIDE_FRONTEND.md).

Dans les exemples, `Authorization: Bearer <accessToken>` est envoyé pour toute route « Connecté ».

## 1. Inscription : `POST /v1/auth/register`
Requête : `{ "phone": "650123456", "password": "motdepasse1" }`

Réponse `201` :
```json
{
  "user": {
    "id": "c2d4e6f8-1a3b-4c5d-8e7f-9a0b1c2d3e4f",
    "phone": "+237650123456",
    "createdAt": 1781517600000,
    "activeBusinessId": null
  },
  "session": {
    "accessToken": "<jeton d'accès : longue chaîne, environ 1 heure>",
    "refreshToken": "<jeton de renouvellement : longue chaîne>",
    "expiresIn": 3600
  },
  "recoveryCode": "ABCD-EFGH-JKAB"
}
```

`recoveryCode` n'est montré **qu'une fois**. `session.expiresIn` est en secondes.

## 2. Profil : `GET /v1/me` (juste après l'inscription, aucune entreprise)
```json
{
  "user": {
    "id": "c2d4e6f8-1a3b-4c5d-8e7f-9a0b1c2d3e4f",
    "phone": "+237650123456",
    "createdAt": 1781517600000,
    "activeBusinessId": null
  },
  "businesses": [],
  "activeBusinessId": null
}
```

## 3. Création d'une entreprise : `POST /v1/businesses`
Requête : `{ "name": "Boutique Mama Ngo", "activityType": "Commerce de détail", "taxpayerNumber": "M012345678901A", "regime": "SIMPLIFIED", "firstFiscalYearStart": "2026-01-01" }`

Réponse `201` (l'exercice 2026 est ouvert, l'entreprise devient active) :
```json
{
  "business": {
    "id": "3f0c1d52-8a6e-4b7a-9c11-2d4e5f60a1b2",
    "ownerId": "c2d4e6f8-1a3b-4c5d-8e7f-9a0b1c2d3e4f",
    "name": "Boutique Mama Ngo",
    "activityType": "Commerce de détail",
    "taxpayerNumber": "M012345678901A",
    "regime": "SIMPLIFIED",
    "createdAt": 1781517600000,
    "modifiedAt": 1781517600000
  },
  "fiscalYear": {
    "id": "a7b9c8d1-5e24-4f3a-b0c6-91e2d3f4a5b6",
    "businessId": "3f0c1d52-8a6e-4b7a-9c11-2d4e5f60a1b2",
    "startDate": "2026-01-01",
    "endDate": "2026-12-31",
    "status": "OPEN",
    "createdAt": 1781517600000,
    "modifiedAt": 1781517600000,
    "closedAt": null
  },
  "activeBusinessId": "3f0c1d52-8a6e-4b7a-9c11-2d4e5f60a1b2"
}
```

## 4. Enregistrer une vente : `POST /v1/businesses/{businessId}/fiscal-years/{fiscalYearId}/operations`
Requête (4 sacs de riz à 15 000 FCFA, 60 000 FCFA reçus par MTN) :
```json
{ "operationId": "11111111-2222-4333-8444-555555555555",
  "operation": { "type": "SALE", "date": "2026-03-15", "paymentMethod": "MTN_MOMO", "product": "Riz 25 kg",
                 "quantity": 4, "unitPrice": 15000, "amountReceived": 60000, "customerName": "Mme Atangana" } }
```
Réponse `201` (le total `amount` est calculé par le serveur) :
```json
{
  "operation": {
    "id": "11111111-2222-4333-8444-555555555555",
    "businessId": "3f0c1d52-8a6e-4b7a-9c11-2d4e5f60a1b2",
    "fiscalYearId": "a7b9c8d1-5e24-4f3a-b0c6-91e2d3f4a5b6",
    "date": "2026-03-15",
    "paymentMethod": "MTN_MOMO",
    "categoryCode": "701",
    "receipts": [],
    "status": "ACTIVE",
    "cancelledAt": null,
    "cancelReason": null,
    "version": 1,
    "lastMutationId": null,
    "createdAt": 1781517600000,
    "modifiedAt": 1781517600000,
    "type": "SALE",
    "amount": 60000,
    "product": "Riz 25 kg",
    "quantity": 4,
    "unitPrice": 15000,
    "amountReceived": 60000,
    "customerName": "Mme Atangana",
    "customerId": "generated-id-3"
  },
  "fiscalYearStatus": "IN_PREPARATION"
}
```

## 5. Tableau de bord : `GET /v1/businesses/{businessId}/fiscal-years/{fiscalYearId}/dashboard`
Après la vente ci-dessus et une dépense « Loyer mars » de 50 000 FCFA en espèces :
```json
{
  "fiscalYearId": "a7b9c8d1-5e24-4f3a-b0c6-91e2d3f4a5b6",
  "startDate": "2026-01-01",
  "endDate": "2026-12-31",
  "status": "IN_PREPARATION",
  "totals": {
    "revenue": 60000,
    "purchases": 0,
    "expenses": 50000,
    "estimatedResult": 10000
  },
  "treasury": {
    "inflow": 60000,
    "outflow": 50000,
    "net": 10000,
    "byPaymentMethod": [
      {
        "paymentMethod": "MTN_MOMO",
        "inflow": 60000,
        "outflow": 0,
        "net": 60000
      },
      {
        "paymentMethod": "ORANGE_MONEY",
        "inflow": 0,
        "outflow": 0,
        "net": 0
      },
      {
        "paymentMethod": "CASH",
        "inflow": 0,
        "outflow": 50000,
        "net": -50000
      }
    ]
  },
  "monthly": [
    {
      "month": "2026-01",
      "revenue": 0,
      "purchases": 0,
      "expenses": 0,
      "result": 0
    },
    {
      "month": "2026-02",
      "revenue": 0,
      "purchases": 0,
      "expenses": 0,
      "result": 0
    },
    {
      "month": "2026-03",
      "revenue": 60000,
      "purchases": 0,
      "expenses": 50000,
      "result": 10000
    },
    {
      "month": "2026-04",
      "revenue": 0,
      "purchases": 0,
      "expenses": 0,
      "result": 0
    },
    {
      "month": "2026-05",
      "revenue": 0,
      "purchases": 0,
      "expenses": 0,
      "result": 0
    },
    {
      "month": "2026-06",
      "revenue": 0,
      "purchases": 0,
      "expenses": 0,
      "result": 0
    },
    {
      "month": "2026-07",
      "revenue": 0,
      "purchases": 0,
      "expenses": 0,
      "result": 0
    },
    {
      "month": "2026-08",
      "revenue": 0,
      "purchases": 0,
      "expenses": 0,
      "result": 0
    },
    {
      "month": "2026-09",
      "revenue": 0,
      "purchases": 0,
      "expenses": 0,
      "result": 0
    },
    {
      "month": "2026-10",
      "revenue": 0,
      "purchases": 0,
      "expenses": 0,
      "result": 0
    },
    {
      "month": "2026-11",
      "revenue": 0,
      "purchases": 0,
      "expenses": 0,
      "result": 0
    },
    {
      "month": "2026-12",
      "revenue": 0,
      "purchases": 0,
      "expenses": 0,
      "result": 0
    }
  ],
  "spendingByCategory": [
    {
      "categoryCode": null,
      "label": "Sans catégorie",
      "amount": 50000
    }
  ],
  "counts": {
    "sales": 1,
    "purchases": 0,
    "expenses": 1,
    "cancelled": 0,
    "uncategorized": 1,
    "withoutReceipt": 1
  }
}
```

## 6. Une erreur métier : mauvais mot de passe (`POST /v1/auth/login`, HTTP 401)
```json
{
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "Mot de passe incorrect, réessayez"
  }
}
```

## 7. Une erreur de validation : numéro invalide (`POST /v1/auth/register`, HTTP 400)
```json
{
  "error": {
    "field": "phone",
    "code": "INVALID_PHONE",
    "message": "Ce numéro ne semble pas correct"
  }
}
```

Règle générale : **toute erreur a la forme `{ "error": { "code", "message", ... } }`**. Décidez avec `code`, affichez `message` (déjà en français) et, s'il y a un `field`, placez-le sous le champ concerné.
