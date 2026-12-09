"""
Suites in the order they run. The order matters: later suites use the sessions and records
earlier ones create, and the sample-data journeys run before the suites that add QA records.
"""
from . import admin, auth, customer, final, generated, platform, portals


def all_suites(catalogue, config):
    return [
        auth.AUTH,
        platform.PLATFORM,
        *generated.build(catalogue, config),
        portals.ADM, portals.CLP, portals.ISO, portals.DSG, portals.DLR,
        customer.STO, customer.CUS, customer.CHK, customer.CED, customer.SCN,
        admin.ACC, admin.PIN, admin.PAR, admin.CAT, admin.FIL, admin.DLM, admin.MKT, admin.BIL, admin.ORD, admin.ENG, admin.NTF,
        final.BG, final.ABU, final.CON, final.PRF, final.COV,
    ]
