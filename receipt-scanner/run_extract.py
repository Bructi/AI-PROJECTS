import sys, json
from pydantic import ValidationError
from app.extract import extract_receipt

if __name__ == "__main__":
    path = sys.argv[1] if len(sys.argv) > 1 else "sample.jpg"
    try:
        receipt, raw = extract_receipt(path)
        print(json.dumps(receipt.model_dump(mode="json"), indent=2, default=str))
    except ValidationError as e:
        print("Model returned JSON that didn't match the schema:\n", e)
        print("Raw output was:\n", json.dumps(raw, indent=2, default=str))
