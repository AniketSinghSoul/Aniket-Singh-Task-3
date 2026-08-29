class ImageGenerationError(Exception):
    """Base exception for image generation studio."""
    def __init__(self, message: str, status_code: int = 500):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class ProviderTimeoutError(ImageGenerationError):
    """Raised when external image generation provider times out."""
    def __init__(self, message: str = "Image generation timed out. Please try again."):
        super().__init__(message, status_code=408)


class ProviderConnectionError(ImageGenerationError):
    """Raised when there is a connection failure with the provider."""
    def __init__(self, message: str = "Failed to connect to the image generation service."):
        super().__init__(message, status_code=502)


class ImageValidationError(ImageGenerationError):
    """Raised when generated image fails integrity checks."""
    def __init__(self, message: str = "Generated image data was incomplete or corrupted. Please try again."):
        super().__init__(message, status_code=422)


class InvalidParameterError(ImageGenerationError):
    """Raised when input parameters fail validation."""
    def __init__(self, message: str):
        super().__init__(message, status_code=400)
