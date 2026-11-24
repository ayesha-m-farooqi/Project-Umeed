import logging

log = logging.getLogger("umeed.notify")


def notify_alert(alert, contacts, hospital):
    """
    MVP: only logs who WOULD be notified. Real SMS and emergency calls are Planned.
    Returns the 'notified' object from the API contract.
    """
    names = [c["name"] for c in contacts]
    hospital_name = hospital["name"] if hospital else None
    log.warning(
        "ALERT %s for user %s confirmed. Would notify contacts=%s hospital=%s",
        alert["id"], alert["user_id"], names, hospital_name,
    )
    return {"contacts": names, "hospital": hospital_name}