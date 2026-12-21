"""Run alongside a planned local server restart. This check never stops any process."""
from time import monotonic,sleep
import socket
import requests
from scout_schedule_check import post,change,state,rev,check_ran,move_deadline


def online():
    try:
        with socket.create_connection(('127.0.0.1',8746),timeout=.45):
            return True
    except OSError:
        return False


def wait_for_state(expected,seconds=100):
    until=monotonic()+seconds
    while monotonic()<until:
        if online()==expected:
            return
        sleep(.25)
    raise TimeoutError('No planned server transition observed')


def run(member):
    post(member,'agent_memory',skill='Flutter',interest='Developer',years=1,project='Fictional schedule test')
    change(member,'save_schedule','jobs',hours=6,city='Kakinada')
    first=check_ran(member,'jobs')
    assert first['alerts']
    last=first['schedules']['jobs']['runs'][0]['at']
    saved=rev(member)
    post(member,'read_alerts',ids=[a['id'] for a in first['alerts']],revision=saved)
    print('READY existing local schedule is read. Waiting for the planned restart.',flush=True)
    wait_for_state(False)
    move_deadline(saved,'jobs')
    print('Observed offline service and moved the synthetic schedule deadline.',flush=True)
    wait_for_state(True)
    resumed=check_ran(member,'jobs',last)
    runs=resumed['schedules']['jobs']['runs']
    assert len(runs)==2 and runs[0]['added']==0 and runs[0]['matched']>=1
    assert not resumed['alerts'] and not resumed['threads'] and rev(member)==saved
    print('PASS account, read receipts, schedule and one catch-up across server restart')


if __name__=='__main__':
    with requests.Session() as member:
        post(member,'start',alias='Schedule restart demo',adult=True,consent=True)
        try:
            run(member)
        finally:
            if not online():
                wait_for_state(True)
            post(member,'delete')
