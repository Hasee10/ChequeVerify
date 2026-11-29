# Image upload requirements
category: upload

## upload.formats | Accepted image formats
sources: API § Only `image/png` and `image/jpeg` are accepted.; APP § ALLOWED = 
The backend accepts {{fact:limits.formats}} only. The first bytes of the file must match its declared type, so a renamed text file or an image saved with the wrong extension is refused with `content_mismatch`. Other formats are refused with `unsupported_media_type`. The workspace checks the type before sending, so most wrong files never reach the server.

## upload.limits | Size and dimension limits
sources: APP § MAX_BYTES = ; APP § MAX_SIDE = ; APP § MAX_PIXELS = ; APP § MIN_SIDE = 
An image may be at most {{fact:limits.max_upload_mib}} MiB, at most {{fact:limits.max_image_side_px}} px on its longest side and at most {{fact:limits.max_image_pixels}} pixels in total. Each side, and each drawn box after scaling, must be at least {{fact:limits.min_side_px}} px. The workspace refuses files over the size limit before sending them.

## upload.orientation | Phone photos and EXIF orientation
sources: API § normalised to 0..1 against the uploaded image after EXIF rotation; FE_ROI § imageOrientation: "from-image"
Phone photos often store their rotation as EXIF metadata. The workspace displays the cheque after applying that rotation, and the box coordinates refer to the rotated image, which is also what the server crops. A box drawn on a sideways-looking photo therefore lands on the same pixels the server reads.

## upload.consent | Only synthetic or consented images
sources: FE_LAB § Use synthetic or consented images only.; DEMO § Do not use real cheques or anyone's banking details.
Use synthetic images or images you have consent to use. Do not upload real cheques or anyone's banking details. The project was never evaluated on real cheques.
