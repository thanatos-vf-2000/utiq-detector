# utiq-detector
Utiq - After Cookies, Your Carrier's Ad Tracking

![Utiq Detector](icons/icon128.png "Utiq Detector")

1. Utiq is an advertising identifier created by 36 European telecom operators (Orange, Deutsche Telekom, Vodafone, Telefónica) that tracks users via their internet connection rather than through cookies, rendering standard protective measures (clearing the cache, incognito mode, switching devices) ineffective.
1. The Utiq identifier applies to your entire household, not just you: if someone else accepts it on your connection, their browsing activity gets mixed in with yours under the same label, unlike cookies, which stay within a single browser.
1. Utiq uses CNAME cloaking to impersonate the site itself and bypass tracker blockers, but you can block it in 30 seconds at consenthub.utiq.com or opt out on every site that implements it.


## 📦 Installation in Chrome
- Unzip the file
- Go to chrome://extensions/
- Enable Developer Mode (top right)
- Click "Load unpacked extension"
- Select the utiq-detector folder
- Enable the extension
- Enable blocking in `Utiq detector`
- Optionally disable the Cloudflare DNS lookup toggle if you don't want the extension to query cloudflare-dns.com

## 🔍 What the plugin detects
4 parallel detection methods:

|Method|Description|
|------------------------- | -------------------------------------------------|
|Network fetch/XHR/Beacon|Intercepts all requests to utiqcontent.com, utiq.com, etc.|
|DOM scan|Detects `<script>`, `<iframe>`, and `<img>` elements pointing to Utiq, including those dynamically injected (MutationObserver)|
| CNAME via DNS-over-HTTPS| Requests to Cloudflare DoH to resolve the CNAMEs of ~12 common subdomains of the visited site|
|CNAME chain| Recursive resolution: if a CNAME points to another CNAME that points to Utiq|


Test on renault.fr or aufeminin.com: the plugin will detect calls to utiqcontent.com in the page's scripts.

## 🛡 Block
The "Block Utiq" toggle uses Chrome's declarativeNetRequest API (MV3) to natively block requests to all known Utiq domains-without a proxy, directly at the browser level. A badge changes color: red ⚠ if detected, green 🛡 if blocked.

## ☁ Cloudflare DNS lookup
By default, the extension queries Cloudflare's DNS-over-HTTPS resolver (`cloudflare-dns.com`) to detect CNAME cloaking on the visited site. If you'd rather not have the extension make requests to Cloudflare, disable the "Cloudflare DNS lookup" toggle below "Block Utiq" in the popup. This takes effect immediately (no page reload needed) but disables CNAME-based detection - the plugin will still detect Utiq via direct URL patterns (network requests and DOM scan).

## 🙌 Utiq consentements
You can visit the [Utiq](https://consenthub.utiq.com/) website (https://consenthub.utiq.com/) to revoke your consent and block tracking for one year.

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