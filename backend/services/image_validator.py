import io
import os
from PIL import Image
from backend.utils.errors import ImageValidationError

class ImageValidator:
    @staticmethod
    def validate_and_save(image_bytes: bytes, filepath: str) -> bool:
        """
        Validates the binary integrity of the image using Pillow.
        1. Checks that content exists and is not empty.
        2. Opens image structure using Image.open.
        3. Calls verify() to verify structural headers.
        4. Reopens and calls load() to force complete pixel decoding (checks for truncated data).
        5. Saves safely to disk if valid.
        """
        if not image_bytes or len(image_bytes) == 0:
            raise ImageValidationError("Generated image data was empty.")

        try:
            # Check structure (verify checks headers)
            img_io = io.BytesIO(image_bytes)
            img = Image.open(img_io)
            img.verify()
            
            # Reopen and force full pixel decode to catch corruption or truncation
            img_io_full = io.BytesIO(image_bytes)
            img_full = Image.open(img_io_full)
            img_full.load()
            
            # Determine correct format and check if size is non-zero
            if img_full.width == 0 or img_full.height == 0:
                raise ImageValidationError("Generated image has invalid dimensions (0x0).")
                
            # Write to disk
            with open(filepath, "wb") as f:
                f.write(image_bytes)
            
            return True
            
        except Exception as e:
            # Ensure partial files are deleted
            if os.path.exists(filepath):
                try:
                    os.remove(filepath)
                except Exception:
                    pass
            if isinstance(e, ImageValidationError):
                raise e
            raise ImageValidationError(
                f"Generated image data was incomplete or corrupted. Please try again. (Details: {str(e)})"
            )
