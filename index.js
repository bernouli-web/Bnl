const express = require("express");
const {WebSocketServer} = require("ws");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const pool = require("./db");
const path = require('path');
const fs = require("fs").promises;
const fsn = require("fs");
const multer = require("multer");
const strict = require("assert/strict");
require('dotenv').config();

createdb("gendb");
let pools = require("./dby");

admintab("admin","attente","adminatt","users");
adtabcr("roottable");

const app = express();

app.use(express.json());
app.use(cookieParser());

const SECRET_KEY = process.env.SECRET_KEY;

//// for multer
    const storage = multer.diskStorage({
        destination : (req,file, cb) => {
                const admindirs = path.join(__dirname,"secure","admins");
                if(!fsn.existsSync(admindirs)){
                    fsn.mkdirSync(admindirs, {recursive : true});
                    if(fsn.existsSync(path.join(admindirs,req.query.admin))){
                        console.log(`admin ${req.query.admin} doesn't exits in folder`);
                   // return res.json({status : "error",message: `admin ${req.query.admin} doesn't exits in folder`});
                    }
                }
                else {
                    const npath = path.join(path.join(admindirs,req.query.admin),"users",req.query.mail,"sourcedatas");
                    if(!fsn.existsSync(npath)){
                        fsn.mkdirSync(npath, {recursive : true});
                    }
                    cb(null, npath);
                }
        },
        filename : (req,file, cb) => {
            const name = Date.now()+"_"+path.extname(file.originalname);
            cb(null, name);
        }
    })
    const upload = multer({storage});

//////////
/*const wss = new WebSocketServer({port : 5000, host : '0.0.0.0'}, () => {
    console.log("websocket en cors d'exécution");
});
*/
const verifytoken = (req,res,next) => {
    try{
    const token = req.cookies.auth_token;
    if(!token){
       return res.json({error : "Accès réfusé, aucun jeton trouvé !!"});
    }
    try{
      jwt.verify(token, SECRET_KEY, (err, us) => {
            if(err){
                return res.status(403).json({err : "jeton invalide ou expiré"});
            }
            req.user = us;
            next();
        });
    }
    catch(e){
        return res.status(403).json({err : e});
    }
}
catch(e){
    console.log(e);
    return res.status(404).json({err : e});
}
}
app.use("/public",express.static(__dirname+"/public"));
app.use("/secure",verifytoken,express.static(__dirname+"/secure"));

//for admin

const pdir = path.join(__dirname,"public");
const sdir = path.join(__dirname,"secure");

app.get("/",(req, res) => {
    res.sendFile(path.join(pdir, "newcompte.html"));
});
app.get("/api/getparents", async(req,res) => {
    const [childid] = await pools.query(`SELECT id,deces FROM users WHERE email=? AND lignee=? AND adminmail=?`,[req.query.mail,req.query.lignee,req.query.admin]);
    const [r] = await pools.query(`SELECT u.* FROM users u JOIN liens ls ON u.id=ls.husband_id WHERE ls.child_id=?`,[childid[0].id]);
    const [r2] = await pools.query(`SELECT u.* FROM users u JOIN liens ls ON u.id=ls.wife_id WHERE ls.child_id=?`,[childid[0].id]);

    return res.status(200).send({mari : r,femme : r2,deces : childid[0].deces});
})
app.get("/logout",(req,res) => {
    try{
    res.clearCookie("auth_token");
    res.status(200).json({status : "OK",message : "Deconnexion réussie",connexion : "../public/confirm.html"});
    }
    catch(e){
        res.status(500).json({message : e});
    }
})
app.get("/getdescfor",verifytoken,async (req,res) => {
    const um = req.query.um;
    const lignee = req.query.lignee;
    const admin = req.query.admin;
    const id = req.query.id;

    const [idp] = await pools.query(`SELECT id FROM users WHERE email=? AND lignee=? AND adminmail=?`,[um,lignee,admin]);

    if(id == "descfor"){
    const [data] = await pools.query(`SELECT u.* FROM users u JOIN liens ls ON u.id=ls.child_id WHERE ls.husband_id=?`,[idp[0].id]);
    if(data){
        return res.json(data);
    }
    }
    else if(id == "married"){
        const [ism] = await pools.query(`SELECT u.nom,u.postnom,u.prenom,u.email FROM users u JOIN liens ls ON u.id=ls.wife_id WHERE ls.husband_id=? && ls.child_id IS NULL`,[idp[0].id])
        if(ism){
            return res.json(ism);
        }
    }
    return null;
})
app.post("/selected",async(req,res) => {
    const p = req.query.name;
    const m = req.query.mail;
    if(p == "ondemande"){
    const [r] = await pools.query(`SELECT *FROM attente WHERE adminmail=?`,[m]);
    return res.send(r);
    }
    else if(p == "persinf"){
        const m = req.query.mail;
        const [infadmin] = await pools.query("SELECT *FROM admin WHERE email=?",[m]);
        if(infadmin.length > 0){
            return res.send(infadmin);
        }
    }
    else if(p == "mydescs"){
        const m = req.query.mail;
        const [rows] = await pools.query(`SELECT nom,email,lignee,bibliographie FROM users WHERE adminmail=? && usertype=?`,[m,"L"]);
        if(rows.length > 0){
        return res.json({rows});
    }
    return res.json({rows : null});
}
else if(p == "ucsc"){
    if(req.query.typ == "ML"){
    if(req.query.mari.length == 0){
    const [rows] = await pools.query(`SELECT u.nom,u.postnom,u.prenom,u.email FROM users u JOIN liens l ON u.id=l.husband_id WHERE u.adminmail=? AND u.lignee=? AND u.sexe=? AND l.child_id IS NULL`,[m,req.query.lignee,req.query.s]);
    
    if(rows.length > 0){
        return res.json({rows});
    }  
    }
    else if(req.query.mari.length > 0){
        const [idmari] = await pools.query("SELECT id FROM users WHERE email=? AND lignee=? AND adminmail=?",[req.query.mari,req.query.lignee,m]); 
         const [rows] = await pools.query(`SELECT u.* FROM users u JOIN liens l ON u.id=l.wife_id WHERE l.husband_id=? AND u.adminmail=? AND u.lignee=? AND u.sexe=? AND l.child_id IS NULL`,[idmari[0].id,m,req.query.lignee,req.query.s]);
    if(rows.length > 0){
        return res.json({rows});
    }
    }
    }
}
else if(p == "ucs"){
    const lignee = req.query.lignee;
    const sex = req.query.s;
    const for_clause = req.query.for;

    if(sex == "F"){
        const [idmari] = await pools.query("SELECT id FROM users WHERE email=? AND lignee=? AND adminmail=?",[req.query.husband,lignee,m]); 
        const [rows] = await pools.query(`SELECT u.* FROM users u JOIN liens l ON u.id=l.wife_id WHERE l.husband_id=? AND u.adminmail=? AND u.lignee=? AND u.sexe=? AND l.child_id IS NULL`,[idmari[0].id,m,lignee,sex]);
    //const [rows] = await pools.query(`SELECT nom,email,postnom,prenom FROM users WHERE adminmail=? AND lignee=? AND sexe=?`,[m,lignee,sex]);
    //const inrel = await pools.query(`SELECT husband_id FROM liens WHERE `)
    if(rows.length > 0){
        return res.json({rows});
    }
}
else if(sex == "M"){
    if(for_clause == "IS NOT NULL"){
    const [rows] = await pools.query(`SELECT nom,email,postnom,prenom FROM users WHERE adminmail=? AND lignee=? AND sexe=?`,[m,lignee,sex]);
    if(rows.length > 0){
        return res.json({rows});
    }    
}
    else if(for_clause == "IS NULL"){
    const [rows] = await pools.query(`SELECT u.nom,u.email,u.postnom,u.prenom FROM users u JOIN liens l ON u.id=l.husband_id WHERE u.adminmail=? AND u.lignee=? AND u.sexe=? AND l.child_id ${for_clause}`,[m,lignee,sex]);
        if(rows.length > 0){
        return res.json({rows});
    }
}
    //const inrel = await pools.query(`SELECT husband_id FROM liens WHERE `)
}
    return res.json({rows : null});
}
else if(p == "newdesc"){
    if("L" == req.body.typ){
    const [rows] = await pools.query(`SELECT authorization->>'$.nd' AS nd, authorization->>'$.dd' AS dd FROM admin WHERE email=?`,[m]);
    if(rows[0].dd < rows[0].nd){
        // il peut créer
            const r = await insert("users",req.body);
            if(r == "OK"){
                await fs.mkdir(path.join(__dirname,"admins",m,"users",req.body.mail), {recursive : true});
                return res.send({status : "OK",message : `Le membre ${req.body.nom} vient d'être crée avec succès !!`});
            }
            else{
                return res.send({status : "ECHEC",message : r});
            }
        }
        else{
            console.log("limite atteinte")
            return res.json({status : "ECHEC",message : "Vous ne pouvez pas créer une descendance car vous avez atteint la limite"});
        }
        return res.json({status : "ECHEC",message : "Erreur du serveur !!"});
    }
    else{
        const r = await insert("users",req.body);
            if(r == "OK"){
                await fs.mkdir(path.join(__dirname,"admins",m,"users",req.body.mail),{recursive : true});
                return res.send({status : "OK",message : `Le membre ${req.body.nom} vient d'être crée avec succès !!`});
            }
            else{
                return res.send({status : "ECHEC",message : r});
            }
    }
}
});
app.get("/selectedr",async(req,res) => {
    const p = req.query.name;
    if(p == "ondemande"){
    const [r] = await pools.query(`SELECT *FROM adminatt`)
    return res.send(r);
    }
    else if(p == "admins"){
    const [r] = await pools.query(`SELECT *FROM admin`)
    return res.send(r);
    }
});
app.get(`/adminupdate`,verifytoken, async(req,res) => {
    const cled = req.query.cle;
    const val = req.query.val;
    const mail = req.query.mail;

    const q = await pools.query(`UPDATE admin SET ${cled}=? WHERE email=?`,[val,mail]);
    if(q){
       return res.send({status : "OK"});
    }
    return res.send({status : "ECHEC"});
});
app.post("/searchuser", verifytoken, async (req,res) => {
    const data = req.body;
    const input = data.message;

    const [dem] = await pools.query(`SELECT * FROM users WHERE nom LIKE ? AND adminmail=? AND lignee=?`,[`%${input}%`,req.query.admin,req.query.lignee]);
    if(dem.length > 0){
        return res.status(200).send(JSON.stringify({status : "OK",message : dem}));
    }
    else{
    const [dem1] = await pools.query(`SELECT * FROM users WHERE postnom LIKE ? AND adminmail=? AND lignee=?`,[`%${input}%`,req.query.admin,req.query.lignee]);
    if(dem1.length > 0){
        return res.status(200).send(JSON.stringify({status : "OK",message : dem1}));
    }
    else{
    const [dem2] = await pools.query(`SELECT * FROM users WHERE prenom LIKE ? AND adminmail=? AND lignee=?`,[`%${input}%`,req.query.admin,req.query.lignee]);
    if(dem2.length > 0){
        return res.status(200).send(JSON.stringify({status : "OK",message : dem2}));
    }
    }
    }
    return res.status(404).send(JSON.stringify({status : "ECHEC",message : "No content found"}));
})
app.post("/login", async (req,res) => {
    const {password,mail} = req.body;
    if(pools != null){
        const [r] = await pools.query(`SELECT pass,nom,email FROM admin WHERE email=?`,[mail]);
         if(r.length > 0){
        const pw = r[0].pass;
        const name = r[0].nom;
        const mail = r[0].email;
        if(password == pw){
        // ici on configure le jwt avec httponly
        const user = {id : Date.now(), username : name, role : "admin"};

        const token = jwt.sign(user,SECRET_KEY,{expiresIn : '1h'});
        //config et envoie du cookie http-only
        res.cookie('auth_token',token,{
            httpOnly : true,
            secure : false,
            sameSite : 'lax',
            maxAge : 3600000
        });
        return res.status(200).json({url : `../secure/home.html?nom=${name}`,message : "Félicitation, vous avez été approuvé(e) !!",adminame : name, mail : mail});    
    }
         else{
        return res.status(200).json({url : null,message : "Mot de passe incorrect",adminame : name, mail : mail});
         }   
    }
        else {
            const [r2] = await pools.query("SELECT pass,nom,email FROM adminatt WHERE email=?",[mail]);
        if(r2.length > 0){
            const pw = r2[0].pass;
            const name = r2[0].nom;
            const mail = r2[0].email;
            return res.json({url : null,message : name+", Votre demande est encore en entente !!, veuillez informer l'administrateur principale"})
        }
        }
        return res.status(403).json({url : null,message : "Adresse gmail incorrect ou inéxistant"});
    }
})
app.get("/api/removedesc",async (req,res) => {
    const torem = req.query.drm;
    const admail = req.query.admin;

    const r = await pools.query(`DELETE FROM users WHERE adminmail=? AND email=?`,[admail,torem]);
    const [rows] = await pools.query(`SELECT authorization->>'$.dd' AS dd FROM admin WHERE email=?`,[admail]);
        var dd = rows[0].dd;
        dd--;
    const q = await pools.query(`UPDATE admin SET authorization=JSON_SET(authorization,'$.dd','${dd}') WHERE email=?`,[admail]);
    if(!q){
        return res.json({status : "ECHEC",message : "Impossible de supprimer la lignée "+torem});
    }
    return res.json({status : "OK",message : "la lignée "+torem+" a été supprimé correctement"});
})
app.get("isconn",async (req, res) => {
    const ut = req.query.isconn;
    const [r] = await pools.query("SELECT email,nom FROM adminatt WHERE email=?",[ut]);
    if(r.length > 0){
        return res.send({message: `${r[0].nom}, vous êtes en attente pour approbation d'administrateur principale`});
    }
    else{
        const [r2] = await pools.query("SELECT email,nom FROM admin WHERE email=?",[ut]);
        if(r2.length > 0){
            var msg = `Félicitation ${r2[0].nom}, votre demande a été approuvé par l'administrateur principale, cliquez sur 'je possède un compte administrateur puis connectez-vous avec votre mot de passe'`;
           return res.send({conn : 2,mail : r2[0].mail,message : msg});
        }
        return res.send({message : null});
    }
})
app.post("/api/uploadfile", upload.single("file"), async (req, res) => {

    if (!req.file) {
        return res.sendStatus(400);
    }

    const { destination, filename, originalname, mimetype, size } = req.file;

    const [result] = await pools.query(`
        UPDATE users
        SET usersdata = JSON_ARRAY_APPEND(
            JSON_SET(
                COALESCE(usersdata, JSON_OBJECT()),
                '$.source_preuve',
                COALESCE(
                    JSON_EXTRACT(usersdata, '$.source_preuve'),
                    JSON_ARRAY()
                )
            ),
            '$.source_preuve',
            JSON_OBJECT(
                'filename', ?,
                'path', ?,
                'originalname', ?,
                'mimetype', ?,
                'size', ?,
                'title', ?,
                'contenu',?
            )
        )
        WHERE email = ? AND lignee = ? AND adminmail = ?
    `, [
        filename,
        destination,
        originalname,
        mimetype,
        size,
        req.body.title,
        req.body.contenu,
        req.query.mail,
        req.query.lignee,
        req.query.admin
    ]);

    return res.json({
        status: "ok",
        message: result.affectedRows
    });
});
app.get("/api/gsp", async (req,res) => {
    const [q] = await pools.query(`SELECT usersdata FROM users WHERE email=? AND lignee=? AND adminmail=?`,[req.query.mail,req.query.lignee,req.query.admin]);
    if(q.length > 0){
        console.log(JSON.stringify(q));
    const source_preuve = q[0].usersdata.source_preuve;
    return res.json({"status":"ok","source_preuve":source_preuve});
    }
    return res.sendStatus(400);
});
/*
app.post("/api/uploadfile", upload.single("file"), async (req,res) => {
    if(!req.file){
        return res.sendStatus(400);
    }
    const todb = await pools.query(`UPDATE users SET usersdata=JSON_ARRAY_APPEND(usersdata,'$.source_preuve',JSON_ARRAY_APPEND(JSON_OBJECT('title','${req.body.title}')),'contenu','${req.body.contenu}','filepath','${}'`);
    return res.status(200).json({status : "ok",message : "file uploaded successfully",filename : req.file.filename, filepath : req.file.path});
})
*/
app.post("/dataconn", async(req,res) => {
    const ret = await insertadmin("adminatt",req.body);
    return res.status(400).send({message : ret});
})
// for root
app.post("/adminappr", verifytoken, async (req,res) => {
    const admindirs = path.join(__dirname,"secure","admins");
    await fs.mkdir(admindirs, { recursive: true });
      const ans = await attoad(req.body);
        if(ans == "OK"){
            const newadmin = path.join(admindirs,req.body.mail);
             await fs.mkdir(newadmin, { recursive: true });
        }
        return res.json({status : ans});
   // }
   /* else{
        var sql = `DELETE FROM adminatt WHERE email=?`;
        if(await pools.query(sql,[req.body.mail])){
            return res.send({status : "OK"});
        }
        else{
            return res.json({status : "ECHEC"});
        }
    } */
})
app.post("/rootconn",(req,res) => {
    const {p} = req.body;
    try{
    if(p == process.env.PWROOT){
        const data = {
            id : Date.now(),
            userunique : p,
            role : "rootadmin"
        }
    const ident = jwt.sign(data,SECRET_KEY,{expiresIn : "1h"});
    res.cookie("auth_token",ident,{
        httpOnly : true,
        secure : false,
        sameSite : 'lax',
        maxAge : 3600000
    });
    return res.send({status : "OK",page : `../secure/adminroot.html`});
    }
    else{
        return res.send({status : "ECHEC"});
    }
    }
    catch(e){
        console.log(e);
    }
})
app.post(`/api/die`, async (req,res) => {
    console.log(req.query.user);
    console.log(req.body);
    const user = JSON.parse(req.query.user);
    const dedata = req.body
    try{
    const r = await pools.query(`UPDATE users SET decesdata=? WHERE email=? AND lignee=? AND adminmail=?`,[JSON.stringify(dedata),user.email,user.lignee,user.adminmail]);
    if(r){
        if(await pools.query(`UPDATE users SET deces=1 WHERE email=? AND lignee=? AND adminmail=?`,[user.email,user.lignee,user.adminmail])){
            return res.sendStatus(201);
        }
    }
    return res.sendStatus(500);
}
catch(e){
    console.log(e);
}
});
app.get(`/api/getpersnumb`, async (req,res) => {
    const [todbforpersnumb] = await pools.query(`SELECT id FROM users`);
    return res.send(todbforpersnumb.length);
});
app.get(`/api/getfl`, async (req,res) => {
    const [get] = await pools.query(`SELECT id FROM users WHERE lignee='${req.query.lignee}'`);
    return res.send(get.length);
})
app.post(`/adduser`, verifytoken, async (req,res) => {
    const status = req.query.status;
    const data = req.body;
    if(status == "add"){
    const result = await insert("users",data);
    if(result != "OK"){
        return res.json({message : "Impossible d'ajouter membre "+data.nom});
    }
    return res.json({message : data.nom+" est autorisé !!!"});
    }
    else if(status == "noadd"){
        if(await pools.query("DELETE FROM attente WHERE email=?",[data.email])){
            return res.send({message : `La demande pour ${data.nom} est annulée !!!`});
        }
        return res.send({message : `Impossible d'annuler la demande pour ${data.nom}`});
    }
})
// FOR APPS
app.post("/mobile/login", async (req,res) => {
    const jsonm = req.body;
        const [r] = await pools.query("SELECT email FROM attente WHERE email=?",[jsonm.logmail]);
        const [r2] = await pools.query("SELECT * FROM users WHERE email=?",[jsonm.logmail]);
        console.log(JSON.stringify(jsonm));
        if(r.length > 0){
            return res.send(JSON.stringify({id : jsonm.id,mail : jsonm.mail,message : "En attente de l'approbation de l'admin ...",status : "INR"}));
        }
        else if(r2.length > 0){
            if(jsonm.logpass == r2[0].pass){
               // if(r2[0].attached == 1){
               const m = jsonm.mail;
               const user = {id : Date.now(), usermail : m, role : 'user'};

                const token = jwt.sign(user,SECRET_KEY,{expiresIn : '1h'});
                //config et envoie du cookie http-only
                res.cookie('auth_token',token,{
                    httpOnly : true,
                    secure : false,
                    sameSite : 'lax'
                });
              return res.send(JSON.stringify({id : jsonm.id,mail : jsonm.mail,message : "Vous êtes membre, Vous êtes attaché à la lignée de "+r2[0].lignee,status : "OK",data : JSON.stringify(r2[0])}));
            }
            else{
            return res.send(JSON.stringify({id : jsonm.id,mail : jsonm.mail,message : "Mot de passe incorrect",status : "OKN"}));
            }
        }
        else if(r.length == 0 && r2.length == 0){
            return res.send(JSON.stringify({id : jsonm.id,mail : jsonm.mail,message : "Vous ne figurez pas dans aucun registre",status : "NULL"}));
        }
});
app.post("/mobile/register", async (req,res) => {
    console.log("registering");
    const jsonm = req.body;

    const [r] = await pools.query("SELECT email FROM admin WHERE email=?",[jsonm.adminmail]);
        if((r.length > 0) && (r[0].email != jsonm.mail)){
        if(await insert("attente",jsonm) == "OK"){
            return res.send(JSON.stringify({id : jsonm.id,mail : jsonm.mail,message : "Merci d'avoir envoyer les formulaires, votre demande est en attente ...",status : "OK"}));
        } 
        }
        else{
            return res.send(JSON.stringify({id : jsonm.id,mail : jsonm.mail,message : "Adresse admin incorrect",status : "NOMAIL"}));
        }
})
app.post("/api/menuitems", verifytoken, async (req,res) => {
    const id = req.body.id;
    if(id == "modifier"){
        const r = await pools.query(`UPDATE users SET ${req.body.cle}='${req.body.val}'`);
        if(r){
            console.log(req.body.cle+" a été changé en "+req.body.val);
        }
    }
});
/*ws.on('message', async (messagebuffer) => {
    var message = messagebuffer.toString();
    var jsonm = JSON.parse(message);
    console.log(`un message arrive, id : ${jsonm.id}`);
    if(jsonm.id == "register"){
        
    }
    else if(jsonm.id == "login"){

    }
    });
    ws.on("close", () => {
        ws.close();
    });
})
*/
async function attoad(d) {
    var sql = [`START TRANSACTION`,`INSERT INTO admin (nom,postnom,date,sexe,lieu,telephone,email,pass,bibliographie) SELECT nom,postnom,date,sexe,lieu,telephone,email,pass,bibliographie FROM adminatt WHERE `+
        `email='${d.mail}'`,`DELETE FROM adminatt WHERE email='${d.mail}'`,`UPDATE admin SET authorization=JSON_SET(authorization,'$.nd','${d.nd}'),authorization=JSON_SET(authorization,'$.dd','${d.dd}') WHERE email='${d.mail}'`,`COMMIT`];
    if(d.status == "appr"){
        for(let i = 0; i < sql.length; i++){
        try{
    const rec = await pools.query(sql[i]);
        if(rec){
        console.log(sql[i]+" effectué !!, N "+i);
    }
    else{
        if(await pools.query("ROLLBACK")){
        return "ECHEC";
        }
    }
        }
        catch(e){
    if(await pools.query("ROLLBACK")){
        return "ECHEC";
    }
        }
    }
}
else if(d.status == "mod"){
    const rec = await pools.query(sql[3]);
        if(rec){
        console.log(sql[3]+" effectué !!");
    }
    else{
        return "ECHEC";
    }
}
    return "OK";
}
async function attouser(donne){
    var sql = [`START TRANSACTION`,`INSERT INTO users (nom,postnom,prenom,date,sexe,lieu,telephone,pass,email,adminmail,usertype,whatsapp,bibliographie) SELECT nom,postnom,prenom,date,sexe,lieu,telephone,pass,email,adminmail,usertype,whatsapp,bibliographie FROM attente`+
        ` WHERE email='${donne.email}'`,`DELETE FROM attente WHERE email='${donne.email}'`,`UPDATE users SET lignee='${donne.lignee}' WHERE email='${donne.email}'`,`COMMIT`];
    for(let i = 0;i < sql.length; i++){
        if(!await pools.query(sql[i])){
            await pools.query("ROLLBACK");
            return;
        }
        console.log(sql[i]+" exécuté");
    }
    return "OK";
}
async function adtabcr(tbname){
    var r = `CREATE TABLE IF NOT EXISTS ${tbname} (id INT AUTO_INCREMENT PRIMARY KEY,mij VARCHAR(2000) DEFAULT NULL,rootinfj VARCHAR(2000) DEFAULT NULL,applife BOOLEAN DEFAULT TRUE)`;
    const d = await pools.query(r);
    if(d){
        console.log("root tab created");
        return "OK";
    }
    console.log("failed to create root tab");
    return "ECHEC";
}
async function createdb(dbname){
    try{
    var req = `CREATE DATABASE IF NOT EXISTS ${dbname}`;
    const quer = await pool.query(req);
    }
    catch(e){
        console.log(e);
    }
}
async function insertadmin(tab,data){
    var str = `INSERT INTO ${tab} (nom,postnom,prenom,date,lieu,sexe,telephone,pass,email,bibliographie) VALUES (?,?,?,?,?,?,?,?,?,?)`;
    try{
    const vals = [data.nom,data.postnom,data.prenom,data.date,data.lieu,data.sexe,data.number,data.pass,data.gmail,data.bibliographie];
    const r = await pools.query(str,vals);
    if(r){
    console.log(`admin ${data.nom} en attente`);
    return "OK";
    }
    else{
    return "NO";
    }
}
catch(e){
    console.log(e);
}
}
async function admintab(admintab,attente,attadm,user){
    if(pools != null){
        // creation de table admin
        var req = `CREATE TABLE IF NOT EXISTS ${admintab} (id INT AUTO_INCREMENT PRIMARY KEY, nom VARCHAR(255) NOT NULL, postnom VARCHAR(255) NOT NULL,prenom VARCHAR(255) NOT NULL,date DATE NOT NULL`+
        `,lieu VARCHAR(255) NOT NULL,sexe VARCHAR(100) NOT NULL,telephone INT(12) NOT NULL,email VARCHAR(255) NOT NULL UNIQUE,pass VARCHAR(255) NOT NULL,authorization JSON NOT NULL DEFAULT (JSON_OBJECT())`+
        `,bibliographie LONGTEXT DEFAULT NULL,at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB`;
        const e = await pools.query(req);
        if(e){
            console.log("table "+admintab+" created ");
        }
        // creation de table d'attente approbation
        var req2 = `CREATE TABLE IF NOT EXISTS ${attente} (id INT AUTO_INCREMENT PRIMARY KEY, nom VARCHAR(255) NOT NULL, postnom VARCHAR(255) NOT NULL,prenom VARCHAR(255) NOT NULL,date DATE NOT NULL`+
        `,lieu VARCHAR(255) NOT NULL,sexe VARCHAR(100) NOT NULL,telephone INT(12) NOT NULL,pass VARCHAR(255) NOT NULL,email VARCHAR(255) NOT NULL UNIQUE,adminmail VARCHAR(255) NOT NULL,whatsapp INT(12) NOT NULL,bibliographie LONGTEXT DEFAULT NULL,at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`+
        `,usertype VARCHAR(10) DEFAULT "ML",lignee VARCHAR(255) DEFAULT NULL,CONSTRAINT fk_adminmail FOREIGN KEY (adminmail) REFERENCES admin(email) ON UPDATE CASCADE ON DELETE CASCADE)`;
        const e2 = await pools.query(req2);
        if(e){
            console.log("table "+attente+" created ");
        }
        //création de users
        var req3 = `CREATE TABLE IF NOT EXISTS ${user} (id INT AUTO_INCREMENT PRIMARY KEY, nom VARCHAR(255) NOT NULL, postnom VARCHAR(255) NOT NULL,prenom VARCHAR(255) NOT NULL,date DATE NOT NULL`+
        `,lieu VARCHAR(255) NOT NULL,sexe VARCHAR(100) NOT NULL,profession LONGTEXT DEFAULT NULL,telephone INT(12) NOT NULL,pass VARCHAR(255) NOT NULL,email VARCHAR(255) NOT NULL UNIQUE,adminmail VARCHAR(255) NOT NULL,whatsapp INT(12) NOT NULL,attached BOOLEAN DEFAULT FALSE,bibliographie LONGTEXT DEFAULT NULL,at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,`+
        `usertype VARCHAR(10) DEFAULT "ML",lignee VARCHAR(255) DEFAULT NULL,usersdata JSON DEFAULT (JSON_OBJECT()),deces BOOLEAN DEFAULT FALSE, decesdata LONGTEXT DEFAULT NULL, CONSTRAINT fk_adminmailforuser FOREIGN KEY (adminmail) REFERENCES admin(email) ON UPDATE CASCADE ON DELETE CASCADE) Engine=InnoDB`;
        const e3 = await pools.query(req3);
        if(e3){
            console.log("table "+user+" created ");
        }
        // attente for admin
        var req4 = `CREATE TABLE IF NOT EXISTS ${attadm} (id INT AUTO_INCREMENT PRIMARY KEY, nom VARCHAR(255) NOT NULL, postnom VARCHAR(255) NOT NULL,prenom VARCHAR(255) NOT NULL,date DATE NOT NULL`+
        `,lieu VARCHAR(255) NOT NULL,sexe VARCHAR(100) NOT NULL,telephone INT(12) NOT NULL,email VARCHAR(255) NOT NULL UNIQUE,pass VARCHAR(255) NOT NULL UNIQUE,bibliographie LONGTEXT DEFAULT NULL,at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB`;
        const e4 = await pools.query(req4);
        if(e4){
            console.log("table "+attadm+" created ");
        }
        var req5 =  `CREATE TABLE IF NOT EXISTS liens (id INT AUTO_INCREMENT PRIMARY KEY, husband_id INT DEFAULT NULL, child_id INT DEFAULT NULL, wife_id INT DEFAULT NULL, relation_type ENUM('biologique','adoptif','tuteur') DEFAULT NULL, FOREIGN KEY (husband_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY (child_id) REFERENCES users(id) ON DELETE CASCADE, `+
        `FOREIGN KEY (wife_id) REFERENCES users(id) ON DELETE CASCADE, UNIQUE KEY unique_link (husband_id, child_id, wife_id), INDEX idx_husband_id (husband_id), INDEX idx_child_id (child_id), INDEX idx_wife_id (wife_id)) ENGINE=InnoDB;`;
        const e5 = await pools.query(req5);
        if(e5){
            console.log("table liens created ");
        }
        return "OK"
    }
    return "NO";
}
async function insert(table,jv){
    var data = "INSERT INTO "+table+" (nom,postnom,prenom,date,lieu,sexe,profession,usertype,telephone,pass,email,adminmail,lignee,whatsapp,bibliographie) "+
    "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)";
    const vals = [jv.nom,jv.postnom,jv.prenom,jv.date,jv.lieu,jv.sexe,jv.profession,jv.typ,jv.whatsapp,jv.pass,jv.email,jv.adminmail,jv.lignee,jv.whatsapp,jv.bibliographie];
    const tr = await pools.query("START TRANSACTION");
    console.log("tâches lancés");
    const r = await pools.query(data,vals);
    if(!r){
        await pools.query("ROLLBACK");
        return "ECHEC";
    }
    const [child] = await pools.query(`SELECT id FROM users WHERE email=?`,[jv.email]);
    if(jv.typ == "L" && table == "users"){
        const [rows] = await pools.query(`SELECT authorization->>'$.dd' AS dd FROM admin WHERE email=?`,[jv.adminmail]);
        var dd = rows[0].dd;
        dd++;
        const q = await pools.query(`UPDATE admin SET authorization=JSON_SET(authorization,'$.dd','${dd}') WHERE email=?`,[jv.adminmail]);
        if(!q){
            await pools.query("ROLLBACK");
            return "ECHEC";
        }
    }
    if(table == "users"){
    if(jv.typ == "ML"){
        const [papa] = await pools.query(`SELECT id FROM users WHERE email=?`,[jv.pere]);
        const [mama] = await pools.query(`SELECT id FROM users WHERE email=?`,[jv.mere]);
        const q = await pools.query(`INSERT INTO liens (husband_id, wife_id) VALUES (?,?)`,[papa[0].id, mama[0].id]);
        const [lastid] = await pools.query(`SELECT id FROM liens WHERE husband_id=? AND wife_id=? ORDER BY id DESC LIMIT 1`,[papa[0].id,mama[0].id]);
        console.log(`child id : ${child[0].id}, lastid : ${lastid[0].id}`);
        const r = await pools.query(`UPDATE liens SET child_id=? WHERE id=?`,[child[0].id, lastid[0].id]);
        if(!r){
            await pools.query("ROLLBACK");
            return "ECHEC";
        }
    
    }
    else if(jv.typ == "FM"){
        const [wifeid] = await pools.query(`SELECT id FROM users WHERE email=?`,[jv.email]);
        const [husbandid] = await pools.query(`SELECT id FROM users WHERE email=?`,[jv.marimail]);
        const q = await pools.query(`INSERT INTO liens (husband_id,wife_id) VALUES (?,?)`,[husbandid[0].id,[wifeid[0].id]]);
        if(!q){
            await pools.query("ROLLBACK");
            return "ECHEC";
        }
    }
    const [v] = await pools.query(`SELECT email FROM attente WHERE email=?`,[jv.email]);
    if(v.length > 0){
        // l'utilisateur existe dans attente, donc il s'agit de l'approuvation
        await pools.query(`DELETE FROM attente WHERE email=?`,[jv.email]);
    }
}
    if(!await pools.query("COMMIT")){
        await pools.query("ROLLBACK");
        console.log("impossible de commmit");
        return "ECHEC";
    }
    return "OK";
}
app.listen(4000, () => {
    console.log("Serveur demarré sur le port 4000");
})

