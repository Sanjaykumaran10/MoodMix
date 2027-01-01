package com.sanjay.moodmix;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Authenticated encryption of private records. The AES key stays in Android Keystore. */
final class SecureStore {
    static final String PREFIX = "mm2:";
    private static final String ALIAS = "moodmix-records-v2";
    private static SecretKey key(boolean create) throws Exception {
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
        if(store.containsAlias(ALIAS))return (SecretKey)store.getKey(ALIAS,null);
        if(!create)throw new IllegalStateException("Missing record key");
        KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).setRandomizedEncryptionRequired(true).build());
        return gen.generateKey();
    }
    private static byte[] aad(String purpose){return ("MoodMix/v2/"+purpose).getBytes(StandardCharsets.UTF_8);}
    static synchronized String seal(String value,String purpose){
        try{
            if(value==null||purpose==null||purpose.length()>200)return null;
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE,key(true));cipher.updateAAD(aad(purpose));
            byte[] iv=cipher.getIV(), encrypted=cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            if(iv.length!=12)return null;
            return PREFIX+Base64.encodeToString(iv,Base64.NO_WRAP)+":"+Base64.encodeToString(encrypted,Base64.NO_WRAP);
        }catch(Exception e){return null;}
    }
    static synchronized String open(String envelope,String purpose){
        try{
            if(envelope==null||purpose==null||purpose.length()>200||!envelope.startsWith(PREFIX))return null;
            String[] parts=envelope.split(":",-1);if(parts.length!=3)return null;
            byte[] iv=Base64.decode(parts[1],Base64.NO_WRAP);if(iv.length!=12)return null;
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,iv));cipher.updateAAD(aad(purpose));
            return new String(cipher.doFinal(Base64.decode(parts[2],Base64.NO_WRAP)),StandardCharsets.UTF_8);
        }catch(Exception e){return null;}
    }
}
