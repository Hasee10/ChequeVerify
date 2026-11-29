# Field selection and cropping
category: fields

## fields.no-detection | You select the fields; nothing is detected automatically
sources: API § The server does not detect fields itself.; FE_LAB § No automatic field detection.
Neither the backend nor the workspace finds the amount fields on a cheque. In full-cheque mode you draw one box around the amount in figures and one around the amount in words. Pip cannot locate them for you either.

## fields.drawing | Drawing and adjusting the boxes
sources: FE_ROI § drag to draw the; FE_ROI § Shift and arrows resize it.; FE_ROI § Redraw
Drag on the cheque to draw the box for the field that is selected (figures first, then words). Drag inside a box to move it and drag a corner to resize it. With a box focused, the arrow keys move it and Shift with the arrow keys resizes it. Redraw clears the selected box. Zoom in to place small boxes precisely. Two previews below show exactly the pixels that will be sent.

## fields.tight-boxes | Keep each box tight
sources: FE_ROI § Keep each box tight to the handwriting
Draw each box close around the handwriting. A few extra pixels of margin, or a neighbouring printed line inside the box, can change what the model reads. In a live check during development, the same cheque read correctly with tight boxes and was misread with looser ones.

## fields.coordinates | How box coordinates are sent
sources: API § Each ROI is a JSON string `[x0, y0, x1, y1]`; FE_ROI § roundHalfEven
Each box is sent as `[x0, y0, x1, y1]` with values between zero and one, relative to the rotated image. The server turns them into pixels with Python rounding, and the workspace rounds the same way, so the server's crop matches the preview. After a run, Request details lists the server's pixel boxes and says whether they match.

## fields.too-small | A box that is too small
sources: APP § MIN_SIDE = ; API § `roi_too_small`
Each box must be at least {{fact:limits.min_side_px}} px wide and tall in the original image. The workspace keeps Compare disabled until both boxes meet this; the server would otherwise answer `roi_too_small`.
