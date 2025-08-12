import express from 'express'
import axios from 'axios'
import dotenv from 'dotenv'
import { OpenAI } from 'openai'
dotenv.config()

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })


const app = express()
app.use(express.json())

const SHOPIFY_API_VERSION = '2024-07'

app.post('/api/shopify/create-order', async (req, res) => {
  const { customer, line_items } = req.body

  try {
    const response = await axios.post(
      `https://${process.env.SHOPIFY_STORE_DOMAIN}/admin/api/${SHOPIFY_API_VERSION}/orders.json`,
      {
        order: {
          line_items: line_items || [
            {
              title: 'Custom Product',
              price: '10.00',
              quantity: 1
            }
          ],
          customer: customer || {
            first_name: 'John',
            last_name: 'Doe',
            email: 'john.doe@example.com'
          },
          financial_status: 'paid'
        }
      },
      {
        headers: {
          'X-Shopify-Access-Token': process.env.SHOPIFY_ADMIN_API_TOKEN,
          'Content-Type': 'application/json'
        }
      }
    )

    res.status(201).json({ message: 'Order created', data: response.data })
  } catch (error) {
    console.error('Error creating order:', error.response?.data || error.message)
    res.status(500).json({ error: 'Failed to create order', details: error.response?.data || error.message })
  }
})

app.listen(3000, () => {
  console.log('Server running http://localhost:3000')
})


app.post('/api/shopify/voice-order', async (req, res) => {
  const { inputText } = req.body

  if (!inputText) {
    return res.status(400).json({ error: 'Missing inputText' })
  }

  try {
    const prompt = `
You are a Shopify order assistant. Extract structured JSON from the text below.
Text: "${inputText}"

Respond in this exact JSON format:

{
  "customer": {
    "first_name": "string",
    "last_name": "string",
    "email": "string"
  },
  "line_items": [
    {
      "title": "string",
      "price": "number",
      "quantity": number
    }
  ]
}
`

    const chatResponse = await openai.chat.completions.create({
      model: 'gpt-4',
      messages: [
        { role: 'system', content: 'You extract structured JSON order data from user input.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.2
    })

    const extractedJson = JSON.parse(chatResponse.choices[0].message.content)

    const shopifyRes = await axios.post(
      `https://${process.env.SHOPIFY_STORE_DOMAIN}/admin/api/${SHOPIFY_API_VERSION}/orders.json`,
      {
        order: {
          ...extractedJson,
          financial_status: 'paid'
        }
      },
      {
        headers: {
          'X-Shopify-Access-Token': process.env.SHOPIFY_ADMIN_API_TOKEN,
          'Content-Type': 'application/json'
        }
      }
    )

    res.status(201).json({
      message: 'Order created from voice input',
      order: shopifyRes.data,
      extracted: extractedJson
    })
  } catch (err) {
    console.error('Voice order error:', err)
    res.status(500).json({ error: 'Failed to process voice order', details: err.message })
  }
})
