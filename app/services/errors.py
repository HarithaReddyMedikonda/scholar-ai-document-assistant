class DocumentError(Exception):
    """A PDF could not be safely read or did not contain usable text."""


class ProviderError(Exception):
    def __init__(self, public_message: str, status_code: int = 502) -> None:
        super().__init__(public_message)
        self.public_message = public_message
        self.status_code = status_code


class ConfigurationError(ProviderError):
    def __init__(self, public_message: str) -> None:
        super().__init__(public_message, status_code=503)
