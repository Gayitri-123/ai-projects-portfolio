class InvalidURLException(ValueError):
    """Raised when a URL is malformed or unsupported."""


class UnsafeURLException(ValueError):
    """Raised when URL points to disallowed/internal targets."""


class BrowserLaunchException(RuntimeError):
    """Raised when the browser cannot be launched."""


class NavigationException(RuntimeError):
    """Raised when navigation fails."""


class ElementNotFoundException(RuntimeError):
    """Raised when an element cannot be found with fallback locators."""


class StepExecutionException(RuntimeError):
    """Raised when an individual test step fails."""


class PlannerValidationException(ValueError):
    """Raised when planned steps fail validation."""


class ReportGenerationException(RuntimeError):
    """Raised when report generation fails."""


class TestRunTimeoutException(TimeoutError):
    """Raised when a test run exceeds configured maximum duration."""
