// import { GoogleGenAI } from "@google/genai";
// import dotenv from "dotenv";
// import fs from 'fs';

// dotenv.config();

// // The client gets the API key from the environment variable `GEMINI_API_KEY`.
// const ai = new GoogleGenAI(process.env.GEMINI_API_KEY);


// async function main() {
//     try {
//         // Specify the path to your local PDF file
//         const pdfPath = "./pranit.pdf"; // Update this path to your PDF file
        
//         // Check if file exists
//         if (!fs.existsSync(pdfPath)) {
//             throw new Error(`PDF file not found at: ${pdfPath}`);
//         }
        
//         // Read the PDF file as a buffer
//         const pdfBuffer = fs.readFileSync(pdfPath);
        
//         const contents = [
//             { text: "Summarize" },
//             {
//                 inlineData: {
//                     mimeType: 'application/pdf',
//                     data: pdfBuffer.toString("base64")
//                 }
//             }
//         ];

//         const response = await ai.models.generateContent({
//             model: "gemini-2.5-flash",
//             contents: contents
//         });
        
//         console.log(response.text);
//     } catch (error) {
//         console.error("Error processing PDF:", error.message);
//     }
// }

// main();












import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";
import express from "express";
import multer from "multer";
import cors from "cors";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// The client gets the API key from the environment variable `GEMINI_API_KEY`.
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Middleware
app.use(cors());
app.use(express.json());

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
    storage: storage,
    limits: {
        fileSize: 10 * 1024 * 1024, // 10MB limit
    },
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/pdf') {
            cb(null, true);
        } else {
            cb(new Error('Only PDF files are allowed'), false);
        }
    }
});

// Store uploaded PDFs temporarily (in production, use a proper database or cloud storage)
const uploadedFiles = new Map();

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ status: 'OK', message: 'PDF Chat API is running' });
});

// Chat endpoint
app.post('/chat', upload.single('pdf'), async (req, res) => {
    try {
        const { message } = req.body;
        const file = req.file;

        if (!message) {
            return res.status(400).json({ error: 'Message is required' });
        }

        if (!file) {
            return res.status(400).json({ error: 'PDF file is required' });
        }

        console.log(`Processing chat request with PDF: ${file.originalname}`);
        console.log(`Message: ${message}`);

        // Convert PDF buffer to base64
        const pdfBase64 = file.buffer.toString("base64");

        const contents = [
            { text: message },
            {
                inlineData: {
                    mimeType: 'application/pdf',
                    data: pdfBase64
                }
            }
        ];

        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
        
        const result = await model.generateContent([
            message,
            {
                inlineData: {
                    mimeType: 'application/pdf',
                    data: pdfBase64
                }
            }
        ]);

        const aiResponse = result.response.text();
        
        res.json({ 
            response: aiResponse,
            filename: file.originalname,
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error("Error processing chat request:", error);
        
        if (error.message.includes('API key')) {
            return res.status(401).json({ 
                error: 'API key is invalid or missing. Please check your GEMINI_API_KEY environment variable.' 
            });
        }
        
        if (error.message.includes('Only PDF files')) {
            return res.status(400).json({ error: 'Only PDF files are allowed' });
        }
        
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'File size too large. Maximum size is 10MB.' });
        }
        
        res.status(500).json({ 
            error: 'Internal server error. Please try again later.',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// Alternative endpoint for testing with hardcoded PDF (your original functionality)
app.post('/chat-hardcoded', async (req, res) => {
    try {
        const { message, pdfPath = "./pranit.pdf" } = req.body;

        if (!message) {
            return res.status(400).json({ error: 'Message is required' });
        }

        // Check if file exists
        const fs = await import('fs');
        if (!fs.existsSync(pdfPath)) {
            return res.status(404).json({ error: `PDF file not found at: ${pdfPath}` });
        }

        // Read the PDF file as a buffer
        const pdfBuffer = fs.readFileSync(pdfPath);

        const contents = [
            { text: message },
            {
                inlineData: {
                    mimeType: 'application/pdf',
                    data: pdfBuffer.toString("base64")
                }
            }
        ];

        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

        const result = await model.generateContent([
            message,
            {
                inlineData: {
                    mimeType: 'application/pdf',
                    data: pdfBuffer.toString("base64")
                }
            }
        ]);

        const aiResponse = result.response.text();
        
        res.json({ 
            response: aiResponse,
            pdfPath: pdfPath,
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error("Error processing hardcoded chat request:", error);
        res.status(500).json({ 
            error: 'Internal server error. Please try again later.',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// Error handling middleware
app.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'File size too large. Maximum size is 10MB.' });
        }
    }
    
    console.error('Unhandled error:', error);
    res.status(500).json({ error: 'Internal server error' });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
});

app.listen(PORT, () => {
    console.log(`🚀 PDF Chat API server is running on port ${PORT}`);
    console.log(`📄 Upload and chat with PDFs at: http://localhost:${PORT}`);
    console.log(`🔍 Health check: http://localhost:${PORT}/health`);
    
    if (!process.env.GEMINI_API_KEY) {
        console.warn('⚠️  WARNING: GEMINI_API_KEY environment variable is not set!');
    }
});

export default app;