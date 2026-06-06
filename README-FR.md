# utiq-detector
Utiq - Après les cookies, le suivi publicitaire par votre opérateur

![Utiq Detector](icons/icon128.png "Utiq Detector")

1. Utiq est un identifiant publicitaire créé par 36 opérateurs de télécommunications européens (Orange, Deutsche Telekom, Vodafone, Telefónica) qui suit les utilisateurs via leur connexion Internet plutôt que par le biais de cookies, rendant ainsi inefficaces les mesures de protection habituelles (vider le cache, mode incognito, changer d'appareil).
1. L'identifiant Utiq s'applique à l'ensemble de votre foyer, et pas seulement à vous : si quelqu'un d'autre l'accepte sur votre connexion, son activité de navigation est mélangée à la vôtre sous la même étiquette, contrairement aux cookies, qui restent confinés à un seul navigateur.
1. Utiq utilise le masquage CNAME pour se faire passer pour le site lui-même et contourner les bloqueurs de traceurs, mais vous pouvez le bloquer en 30 secondes sur consenthub.utiq.com ou vous désinscrire sur chaque site qui l'implémente.


## 📦 Installation dans Chrome
- Décompressez le zip
- Allez sur chrome://extensions/
- Activez le Mode développeur (en haut à droite)
- Cliquez "Charger l'extension non empaquetée"
- Sélectionnez le dossier utiq-detector
- Activer l'extension
- Activer le blocage dans `Utiq detector`

## 🔍 Ce que le plugin détecte
4 méthodes de détection en parallèle :

|Méthode|Description|
|------------------------- | -------------------------------------------------|
|Réseau fetch/XHR/Beacon|Interception de toutes les requêtes vers utiqcontent.com, utiq.com, etc.|
|DOM scan|Détecte les `<script>`, `<iframe>`, `<img>` pointant vers Utiq, y compris injectés dynamiquement (MutationObserver)|
| CNAME via DNS-over-HTTPS| Requêtes vers Cloudflare DoH pour résoudre les CNAME de ~12 sous-domaines courants du site visité|
|CNAME chain| Résolution récursive : si un CNAME pointe vers un autre CNAME qui pointe vers Utiq|


Test avec renault.fr ou aufeminin.com : le plugin détectera les appels vers utiqcontent.com dans les scripts de la page.

## 🛡 Blocage
Le toggle "Bloquer Utiq" utilise l'API declarativeNetRequest de Chrome (MV3) pour bloquer nativement les requêtes vers tous les domaines Utiq connus - sans proxy, directement au niveau du navigateur. Un badge change de couleur : rouge ⚠ si détecté, vert 🛡 si bloqué.

## 🙌 Utiq consentements
Il est possible de se rendre sur le site d'[Utiq](https://consenthub.utiq.com/)  (https://consenthub.utiq.com/)pour supprimer les accords de consentements et bloquer le traçage pour un an.

## 📘Exemples

### Utiq blocked enable
![Utiq blocked enable](img/blocked-enable.png "Utiq blocked enable")

### Detected
![Detected](img/detected.png "Detected")

### Exemple details
![Exemple details](img/lock-exemple.png "Exemple details")


## License

Copyright 2026 @Franck VANHOUCKE

Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file except in compliance with the License. You may obtain a copy of the License at

http://www.apache.org/licenses/LICENSE-2.0
Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the specific language governing permissions and limitations under the License.


For the full license text see [`LICENSE`](LICENSE).