import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:shared_preferences/shared_preferences.dart';

class ProfilePage extends StatefulWidget {
  const ProfilePage({super.key});

  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  Map<String, dynamic>? _userData;
  bool _isLoading = true;
  bool _isEditing = false;
  final _formKey = GlobalKey<FormState>();
  final _nombreController = TextEditingController();
  Uint8List? _newImageBytes;
  final ImagePicker _picker = ImagePicker();

  @override
  void initState() {
    super.initState();
    _loadUserData();
  }

  Future<void> _loadUserData() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final userDataString = prefs.getString('userData');
      if (userDataString != null) {
        setState(() {
          _userData = jsonDecode(userDataString);
          _nombreController.text = _userData!['nombre'];
        });
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error al cargar datos: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _pickImage() async {
    final XFile? pickedFile = await _picker.pickImage(source: ImageSource.gallery);
    if (pickedFile != null) {
      final bytes = await pickedFile.readAsBytes();
      setState(() => _newImageBytes = bytes);
    }
  }

  Future<String?> _uploadToCloudinary(Uint8List fileBytes) async {
    const cloudName = "dxaooh0kz";
    const uploadPreset = "customfit_upload";

    final uri = Uri.parse(
        "https://api.cloudinary.com/v1_1/$cloudName/image/upload");

    final request = http.MultipartRequest('POST', uri)
      ..fields['upload_preset'] = uploadPreset
      ..files.add(
          http.MultipartFile.fromBytes('file', fileBytes, filename: 'avatar.jpg'));

    final response = await request.send();
    final resBody = await response.stream.bytesToString();
    final data = jsonDecode(resBody);

    if (response.statusCode == 200) {
      return data['secure_url'];
    }
    return null;
  }

  Future<void> _updateProfile() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _isLoading = true);

    try {
      String? newAvatarUrl;
      if (_newImageBytes != null) {
        newAvatarUrl = await _uploadToCloudinary(_newImageBytes!);
      }

      final response = await http.put(
        Uri.parse('http://localhost:3000/usuarios/${_userData!['id']}'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'nombre': _nombreController.text,
          'correo_electronico': _userData!['correo_electronico'],
          if (newAvatarUrl != null) 'avatar': newAvatarUrl,
        }),
      );

      if (response.statusCode == 200) {
        // Actualizar datos locales
        final updatedUserData = {
          ..._userData!,
          'nombre': _nombreController.text,
          if (newAvatarUrl != null) 'avatar': newAvatarUrl,
        };

        final prefs = await SharedPreferences.getInstance();
        await prefs.setString('userData', jsonEncode(updatedUserData));

        setState(() {
          _userData = updatedUserData;
          _isEditing = false;
          _newImageBytes = null;
        });

        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('✅ Perfil actualizado correctamente')),
        );
      } else {
        throw Exception('Error al actualizar el perfil');
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('❌ Error: $e')),
      );
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _logout() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('userData');
    if (!mounted) return;
    Navigator.of(context).pushNamedAndRemoveUntil('/login', (route) => false);
  }

  @override
  Widget build(BuildContext context) {
    if (_isLoading) {
      return const Scaffold(
        body: Center(child: CircularProgressIndicator()),
      );
    }

    if (_userData == null) {
      return Scaffold(
        body: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Text('No has iniciado sesión'),
              ElevatedButton(
                onPressed: () => Navigator.pushReplacementNamed(context, '/login'),
                child: const Text('Ir al login'),
              ),
            ],
          ),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text('Mi Perfil'),
        actions: [
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: _logout,
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16.0),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              GestureDetector(
                onTap: _isEditing ? _pickImage : null,
                child: Stack(
                  children: [
                    CircleAvatar(
                      radius: 60,
                      backgroundImage: _newImageBytes != null
                          ? MemoryImage(_newImageBytes!)
                          : _userData!['avatar'] != null
                              ? NetworkImage(_userData!['avatar'])
                                  as ImageProvider
                              : null,
                      child: _userData!['avatar'] == null && _newImageBytes == null
                          ? const Icon(Icons.person, size: 60)
                          : null,
                    ),
                    if (_isEditing)
                      Positioned(
                        right: 0,
                        bottom: 0,
                        child: Container(
                          padding: const EdgeInsets.all(4),
                          decoration: const BoxDecoration(
                            color: Colors.blue,
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(
                            Icons.edit,
                            color: Colors.white,
                            size: 20,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 24),
              if (_isEditing)
                TextFormField(
                  controller: _nombreController,
                  decoration: const InputDecoration(
                    labelText: 'Nombre',
                    border: OutlineInputBorder(),
                  ),
                  validator: (value) {
                    if (value == null || value.isEmpty) {
                      return 'Por favor ingresa tu nombre';
                    }
                    return null;
                  },
                )
              else
                ListTile(
                  title: const Text('Nombre'),
                  subtitle: Text(_userData!['nombre']),
                ),
              const SizedBox(height: 16),
              ListTile(
                title: const Text('Correo electrónico'),
                subtitle: Text(_userData!['correo_electronico']),
              ),
              const SizedBox(height: 24),
              if (_isEditing)
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    TextButton(
                      onPressed: () {
                        setState(() {
                          _isEditing = false;
                          _nombreController.text = _userData!['nombre'];
                          _newImageBytes = null;
                        });
                      },
                      child: const Text('Cancelar'),
                    ),
                    ElevatedButton(
                      onPressed: _updateProfile,
                      child: const Text('Guardar cambios'),
                    ),
                  ],
                )
              else
                ElevatedButton(
                  onPressed: () => setState(() => _isEditing = true),
                  child: const Text('Editar perfil'),
                ),
            ],
          ),
        ),
      ),
    );
  }
}