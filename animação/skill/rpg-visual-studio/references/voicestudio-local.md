# VoiceStudio local

Instalação na máquina Intel i5-1135G7 com Iris Xe, Linux x64. O aplicativo gráfico abre pelo menu VoiceStudio, pelo atalho na área de trabalho ou com `~/.local/bin/voicestudio`. A configuração inicial da interface e do backend HTTP ainda depende do assistente de primeira execução.

Para agentes, use o motor nativo instalado em `~/Applications/VoiceStudio/gerar-voz`. Ele executa em primeiro plano, produz um WAV mono a 24 kHz e libera o modelo e os recursos da GPU ao encerrar. A interface gráfica pode ficar fechada. Execute uma fala por vez. Se Vulkan falhar, tente `GGML_BACKEND=CPU` com o mesmo comando. Os arquivos do modelo Q4_K_M (base e tokenizer) foram baixados e verificados e também estão no cache Hugging Face padrão. Os pesos OmniVoice têm licença CC-BY-NC.

```bash
printf '%s\n' 'Com licença, que eu vou trocar de roupa.' |
  ~/Applications/VoiceStudio/gerar-voz \
    --instruct 'male, middle-aged, low pitch' \
    --duration 3.5 --seed 101 --steps 24 -o amostra.wav
```

O parâmetro de descrição aceita atributos de idade, gênero e altura. A geração de vozes por descrição em português precisa de audição. Mantenha a semente e, após aprovação, use amostras próprias ou autorizadas com transcrição correspondente para manter a identidade vocal. O modelo suporta clonagem com `--ref-wav` e `--ref-text`, mas não clone vozes de biblioteca de terceiros sem autorização. Valide texto com ASR local, escute a interpretação e preserve os áudios aprovados.

As audições desta instalação estão em `animação/cenas/batalha-dragao-escarlate/vozes/teste-voicestudio/`. Compare com o elenco ElevenLabs e a V5 antes de substituir uma voz. Use a montagem local da V5 para encaixar falas e ajustar a mixagem. Não renderize o vídeo completo para uma audição.
