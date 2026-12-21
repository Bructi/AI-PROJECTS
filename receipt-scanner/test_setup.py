from app.config import client, MODEL_NAME
from app.schemas import Receipt, LineItem


def test_schema():
    r = Receipt(
        merchant_name="Blinkit",
        total=450.50,
        items=[LineItem(name="Milk", amount=68.0)],
    )
    print("Schema works! Merchant:", r.merchant_name)


def test_api_connection():
    # A tiny test to see if your API key works
    response = client.chat.completions.create(
        model=MODEL_NAME,
        messages=[
            {"role": "user", "content": "Say 'Hello, receipt scanner is ready!'"}
        ],
        max_tokens=10,
    )
    print("API works! Response:", response.choices[0].message.content)


if __name__ == "__main__":
    test_schema()
    test_api_connection()
