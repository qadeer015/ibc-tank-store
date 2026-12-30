
import urllib.request
import urllib.error
import xml.etree.ElementTree as ET
from urllib.parse import urlparse

SITEMAP = "https://ibctankstore.com/sitemap.xml"

with urllib.request.urlopen(SITEMAP, timeout=20) as response:
    root = ET.fromstring(response.read())

ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}

urls = [
    item.findtext("sm:loc", namespaces=ns)
    for item in root.findall("sm:url", ns)
]

for url in urls:
    try:
        request = urllib.request.Request(
            url,
            headers={"User-Agent": "Mozilla/5.0"}
        )

        with urllib.request.urlopen(request, timeout=15) as response:
            html = response.read().decode("utf-8", errors="replace")
            status = response.status

        import re

        canonical_match = re.search(
            r'<link\b[^>]*rel=["\']canonical["\'][^>]*href=["\']([^"\']+)',
            html,
            re.I
        )

        canonical = canonical_match.group(1) if canonical_match else "MISSING"

        print(f"{status} | {url}")
        print(f"     Canonical: {canonical}")

    except urllib.error.HTTPError as error:
        print(f"{error.code} | {url}")

    except Exception as error:
        print(f"ERROR | {url} | {error}")
