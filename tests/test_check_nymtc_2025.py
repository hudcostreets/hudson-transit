from pathlib import Path

import pytest

from check_nymtc_2025 import WATCH_MARKER, find_report, latest_watch_op

FIXTURES = Path(__file__).parent / 'fixtures'
# https://www.nymtc.org/hub-bound-travel, saved 2026-12-13: reports through 2024.
PAGE_2026_12 = (FIXTURES / 'nymtc-hub-bound-travel-2026-12-13.html').read_text()


def test_current_page_has_no_2025_report():
    assert find_report(PAGE_2026_12) is None


def test_2025_entry_on_current_page():
    """The 2024 entry's anchor texts, as they'd read for 2025."""
    assert find_report(PAGE_2026_12.replace('2024 Hub Bound', '2025 Hub Bound')) == '2025 Hub Bound Travel'


@pytest.mark.parametrize('text, expected', [
    # Anchor texts, in the shapes the 2014–2024 entries use
    ('<p>2025 Hub Bound Travel Report</p>', '2025 Hub Bound Travel'),
    ('<a>2025&nbsp;Hub Bound Excel Tables</a>', '2025&nbsp;Hub Bound Excel'),
    ('<a>2025 Hub Bound Travel Data</a>', '2025 Hub Bound Travel'),
    # File names, in the shapes NYMTC has used
    ('/sites/default/files/2027-03/2025%20Hub%20Bound%20Report.pdf', '2025%20Hub%20Bound%20Report'),
    ('/sites/default/files/rfp/2025%20Hub%20Bound%20Report-%203.18.27.pdf', '2025%20Hub%20Bound%20Report'),
    ('/sites/default/files/2027-03/DM_TDS_Hub_Bound_Travel_2025.zip', 'Hub_Bound_Travel_2025'),
    ('/sites/default/files/rfp/2025_HubBound_Excel.zip', '2025_HubBound_Excel'),
    ('/sites/default/files/rfp/HUBBOUND2025.zip', 'HUBBOUND2025'),
    # Not a 2025 report
    ('/sites/default/files/2025 Hub Bound/DM_TDS_Hub_Bound_Travel_2024.pdf', None),
    ('/sites/default/files/rfp/2023%20Hub%20Bound%20Report-%203.18.25.pdf', None),
    ('/sites/default/files/2026-12/2024%20Hub%20Bound%20Report.pdf', None),
])
def test_find_report(text, expected):
    assert find_report(text) == expected


OLD_BOT = 'B05HUMG4M35'  # nj-crashes "Crash Bot", which HBT used to post as
NEW_BOT = 'B0HBTDATA00'


class FakeClient:
    channel = 'C0B4C1DUJGK'
    bot_ids = ('U0HBTDATA00', NEW_BOT)

    def __init__(self, messages: list[dict]):
        self.messages = messages
        self.requests = []

    def _request(self, api_method: str, params: dict, **kwargs):
        self.requests.append((api_method, params, kwargs))
        return {'ok': True, 'messages': self.messages}


def watch_op(ts: str, bot_id: str) -> dict:
    return {
        'ts': ts,
        'bot_id': bot_id,
        'username': 'HBT Data',
        'text': f':hourglass_flowing_sand: {WATCH_MARKER}. Polled 3x :thread:',
    }


def test_latest_watch_op_skips_other_apps_ops():
    """The newest OP, posted under the same name by the old app, can't be edited with this token."""
    mine = watch_op('1797000000.000100', NEW_BOT)
    client = FakeClient([
        watch_op('1797000000.000300', OLD_BOT),
        {'ts': '1797000000.000200', 'bot_id': NEW_BOT, 'text': ':test_tube: HBT Data Bot smoke test'},
        mine,
    ])
    assert latest_watch_op(client) == mine
    assert client.requests == [
        ('conversations.history', {'channel': 'C0B4C1DUJGK', 'limit': 50}, {'method': 'GET'}),
    ]


def test_latest_watch_op_none_from_this_app():
    client = FakeClient([watch_op('1785400000.000100', OLD_BOT)])
    assert latest_watch_op(client) is None
