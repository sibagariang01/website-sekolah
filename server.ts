import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import { initializeApp, getApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase Config
const configPath = path.join(process.cwd(), "firebase-applet-config.json");
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf-8"));

// Initialize Firebase Admin
let adminApp: any;
try {
  const APP_NAME = "admin-backend";
  const apps = getApps();
  adminApp = apps.find(a => a.name === APP_NAME);
  
  if (!adminApp) {
    console.log(`Initializing Firebase Admin with Project ID: ${firebaseConfig.projectId}`);
    adminApp = initializeApp({
      projectId: firebaseConfig.projectId,
    }, APP_NAME);
    console.log(`Firebase Admin [${APP_NAME}] initialized successfully`);
  }
} catch (error) {
  console.error("Error initializing Firebase Admin:", error);
}

const getAdminAuth = () => getAuth(adminApp);
const getAdminFirestore = () => getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route to check user auth info
  app.get("/api/admin/check-user", async (req, res) => {
    const { email, idToken } = req.query;

    if (!email || !idToken) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    try {
      // 1. Verify the admin's ID Token
      const decodedToken = await getAdminAuth().verifyIdToken(idToken as string);
      const adminUid = decodedToken.uid;

      // 2. Check if the requester is an admin in Firestore
      const db = getAdminFirestore();
      const adminDoc = await db.collection("users").doc(adminUid).get();
      const adminData = adminDoc.data();

      if (!adminData || adminData.role !== "admin") {
        const adminEmail = decodedToken.email?.toLowerCase();
        if (adminEmail !== 'josraisibagariang01@gmail.com' && adminEmail !== 'josrai@smkn1sorkam.sch.id') {
          return res.status(403).json({ error: "Unauthorized: Admin role required" });
        }
      }

      // 3. Check if the user exists in Firebase Auth
      try {
        const normalizedEmail = (email as string).trim().toLowerCase();
        const userRecord = await getAdminAuth().getUserByEmail(normalizedEmail);
        res.json({ 
          exists: true, 
          uid: userRecord.uid, 
          emailVerified: userRecord.emailVerified,
          disabled: userRecord.disabled,
          metadata: userRecord.metadata
        });
      } catch (authErr: any) {
        if (authErr.code === 'auth/user-not-found') {
          res.json({ exists: false });
        } else {
          throw authErr;
        }
      }
    } catch (error: any) {
      console.error("Error checking user auth:", error);
      res.status(500).json({ error: error.message || "Internal server error" });
    }
  });

  // API Route to update user auth info
  app.post("/api/admin/update-user", async (req, res) => {
    const { uid, email, password, idToken } = req.body;

    if (!uid || !idToken) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    try {
      // 1. Verify the admin's ID Token
      const decodedToken = await getAdminAuth().verifyIdToken(idToken);
      const adminUid = decodedToken.uid;

      // 2. Check if the requester is an admin in Firestore
      const db = getAdminFirestore();
      const adminDoc = await db.collection("users").doc(adminUid).get();
      const adminData = adminDoc.data();

      if (!adminData || adminData.role !== "admin") {
        const adminEmail = decodedToken.email?.toLowerCase();
        if (adminEmail !== 'josraisibagariang01@gmail.com' && adminEmail !== 'josrai@smkn1sorkam.sch.id') {
          return res.status(403).json({ error: "Unauthorized: Admin role required" });
        }
      }

      // 3. Update the user in Firebase Auth
      const updateParams: any = {};
      if (email) updateParams.email = email.trim().toLowerCase();
      if (password) updateParams.password = password;

      if (Object.keys(updateParams).length > 0) {
        await getAdminAuth().updateUser(uid, updateParams);
        console.log(`Successfully updated user ${uid} in Firebase Auth`);
      }

      res.json({ success: true });
    } catch (error: any) {
      console.error("Error updating user auth:", error);
      res.status(500).json({ error: error.message || "Internal server error" });
    }
  });

  // API Route to create user in Firebase Auth
  app.post("/api/admin/create-user", async (req, res) => {
    const { email, password, idToken } = req.body;

    if (!email || !password || !idToken) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    try {
      console.log(`Verifying ID Token for create-user... (Token starts with: ${idToken.substring(0, 10)})`);
      // 1. Verify the admin's ID Token
      const decodedToken = await getAdminAuth().verifyIdToken(idToken);
      const adminUid = decodedToken.uid;
      console.log(`ID Token verified for admin: ${adminUid}`);

      // 2. Check if the requester is an admin in Firestore
      const db = getAdminFirestore();
      const adminDoc = await db.collection("users").doc(adminUid).get();
      const adminData = adminDoc.data();

      if (!adminData || adminData.role !== "admin") {
        const adminEmail = decodedToken.email?.toLowerCase();
        if (adminEmail !== 'josraisibagariang01@gmail.com' && adminEmail !== 'josrai@smkn1sorkam.sch.id') {
          console.warn(`Unauthorized access attempt by ${adminEmail}`);
          return res.status(403).json({ error: "Unauthorized: Admin role required" });
        }
      }

      // 3. Create or Update the user in Firebase Auth
      const normalizedEmail = email.trim().toLowerCase();
      console.log(`Attempting to create/update user in Auth: ${normalizedEmail}`);
      try {
        const userRecord = await getAdminAuth().createUser({
          email: normalizedEmail,
          password: password,
        });
        console.log(`Successfully created user ${userRecord.uid} in Firebase Auth`);
        res.json({ success: true, uid: userRecord.uid });
      } catch (authErr: any) {
        if (authErr.code === 'auth/email-already-in-use') {
          const existingUser = await getAdminAuth().getUserByEmail(normalizedEmail);
          await getAdminAuth().updateUser(existingUser.uid, { password: password });
          console.log(`Successfully updated password for existing user ${existingUser.uid}`);
          res.json({ success: true, uid: existingUser.uid, message: "User already existed, password updated." });
        } else {
          console.error("Auth error during createUser:", authErr);
          throw authErr;
        }
      }
    } catch (error: any) {
      console.error("Error creating user auth:", error);
      res.status(500).json({ error: error.message || "Internal server error", code: error.code });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
