"""Fetch only public employer favicons. Never include a member's search terms."""
from cache_company_icons import lookup,icon_bundle,assets
from concurrent.futures import ThreadPoolExecutor
import json
sites={'DoorDash India':'doordash.com','Accordion India':'accordion.com','Redwood Software':'redwood.com','Envoy Global':'envoyglobal.com','GitLab':'gitlab.com','Cohere Health':'coherehealth.com','Zenoti':'zenoti.com','Twilio':'twilio.com','Stripe':'stripe.com','Groww':'groww.in','Druva':'druva.com','MongoDB':'mongodb.com','Elastic':'elastic.co'}
if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=4) as pool:
        icons={key:raw for key,raw in zip(sites,pool.map(lookup,sites.values())) if raw}
    print('Icons',len(icons),'Unavailable',sites.keys()-icons.keys())
    if icons:
        (assets/'icons-employers.json').write_text(json.dumps({**icon_bundle(icons),'sites':sites}))
