from gtts import gTTS

gTTS("Hello Sara, how are you today?", lang="en").save("demo/test_en.mp3")
gTTS("سارہ، آپ آج کیسی ہیں؟", lang="ur").save("demo/test_ur.mp3")
print("Saved demo/test_en.mp3 and demo/test_ur.mp3")